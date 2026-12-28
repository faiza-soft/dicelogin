import { readFileSync } from "node:fs";
import { UsageError, parseArgs, str } from "./args.mjs";
import { COMMANDS, DEFAULT_ACTION, readTextFrom } from "./commands.mjs";
import { readConfig, settings, writeConfig } from "./config.mjs";
import { ApiError, call } from "./http.mjs";

const VERSION = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version;

export const HELP = `dicelogin — DiceLogin from the command line

Usage: dicelogin <command> [options]

Account
  login [--key KEY] [--local-key KEY]   Save your API key (Account → API and webhooks)
  logout                                Forget the saved keys
  whoami                                The API it talks to and whether the key works

Profiles  (a profile is its id, or its number like #12)
  profiles [list] [--search T] [--group NAME] [--tag T]
  profiles get <profile> [--pin PIN]
  profiles create --name N [--os windows|mac|linux|android|ios] [--browser dicecore|dicefox]
                  [--proxy type://user:pass@host:port] [--saved-proxy ID] [--group-id ID] [--tag T] [--note T]
  profiles bulk-create --count 50 [--name "Shop {n}"] [--proxies FILE] [--template ID] [same as create]
  profiles delete <profile>...          Move to the trash
  profiles restore <id>...              Bring back from the trash
  profiles start <profile> [--device ID] [--headless]
                                        Open it on a computer running DiceLogin (remote control on)
  profiles start <profile> --local [--headless] [--pin PIN]
                                        Open it on this computer and print the automation address
  profiles stop <profile> [--local] [--device ID]

Proxies, groups, devices
  proxies [list]
  proxies import <FILE|-> [--type http|https|socks5|socks4|ssh] [--dry-run]
  proxies check [<id>...]               Check all saved proxies, or the ones given
  groups [list]   |   groups create <name> [--color #hex]
  devices                               Computers connected for remote control

Automation
  runs [list]   |   runs get <id>   |   runs cancel <id>
  runs start --kind open|close|flow|script|cookies --profiles <p1,p2,…>
             [--flow ID] [--script NAME] [--sites a.com,b.com] [--device ID]
  flows [list]
  usage [--days 30]

Anything else
  api <METHOD> <path> [--data JSON|@file] [--local]
                                        Any cloud API (or --local: Local API) call, e.g. api GET /templates

Options
  --json             Print JSON (for scripts)
  --key KEY          API key for this call (or DICELOGIN_KEY)
  --api-url URL      Default ${"https://api.dicelogin.com/api/v1"} (or DICELOGIN_API_URL)
  --local-url URL    Default http://127.0.0.1:17900/api/v1 (or DICELOGIN_LOCAL_URL)
  --local-key KEY    Local API key, if it isn't your cloud key (or DICELOGIN_LOCAL_KEY)

Docs: https://dicelogin.com/docs/cli`;

/**
 * @param {string[]} argv
 * @param {{ env: Record<string, string | undefined>, out: (s: string) => void, err: (s: string) => void, stdin: AsyncIterable<any>, fetch?: typeof fetch }} io
 * @returns {Promise<number>} the exit code
 */
export const main = async (argv, io) => {
  const { _, flags } = parseArgs(argv);
  const [topic, maybeAction, ...rest] = _;
  if (flags.version) {
    io.out(VERSION);
    return 0;
  }
  if (!topic || topic === "help" || flags.help) {
    io.out(HELP);
    return 0;
  }
  try {
    if (topic === "login") return await login(io, flags);
    if (topic === "logout") {
      const { key: _k, localKey: _l, ...keep } = readConfig(io.env);
      writeConfig(io.env, keep);
      io.out("Signed out: the saved keys are gone.");
      return 0;
    }
    const conf = settings(io.env, flags);
    const cloud = (method, path, body, headers) => call({ base: conf.apiUrl, key: conf.key, fetch: io.fetch, where: "cloud" }, method, path, body, headers);
    const local = (method, path, body) => call({ base: conf.localUrl, key: conf.localKey, fetch: io.fetch, where: "local" }, method, path, body);
    const print = (value, human) => io.out(flags.json || !human ? JSON.stringify(value, null, 2) : human());

    if (topic === "whoami") {
      const { profiles } = await cloud("GET", "/profiles");
      print({ apiUrl: conf.apiUrl, profiles: profiles.length }, () => `${conf.apiUrl}\nThe key works: ${profiles.length} profile${profiles.length === 1 ? "" : "s"} in this workspace.`);
      return 0;
    }

    const group = COMMANDS[topic];
    if (!group) throw new UsageError(`Unknown command "${topic}". Run "dicelogin help".`);
    let action = maybeAction;
    let args = rest;
    // "dicelogin profiles" → list; "dicelogin api GET /x" → call GET /x
    if (!action || !group[action]) {
      action = DEFAULT_ACTION[topic];
      args = maybeAction === undefined ? [] : [maybeAction, ...rest];
    }
    if (!group[action]) throw new UsageError(`Unknown command "${topic} ${maybeAction}". Run "dicelogin help".`);
    await group[action]({ cloud, local, flags, args, print, readText: readTextFrom(io.stdin) });
    return 0;
  } catch (err) {
    if (err instanceof UsageError) {
      io.err(err.message);
      return 2;
    }
    if (err instanceof ApiError) {
      io.err(err.message);
      return 1;
    }
    io.err(err instanceof Error ? err.message : String(err));
    return 1;
  }
};

const login = async (io, flags) => {
  let key = str(flags, "key");
  if (!key) {
    io.err("Paste your API key (Account → API and webhooks), then press Enter:");
    key = await readLine(io.stdin);
  }
  key = (key ?? "").trim();
  if (!key) throw new UsageError("No key given.");
  const saved = readConfig(io.env);
  const next = { ...saved, key };
  const localKey = str(flags, "local-key");
  if (localKey) next.localKey = localKey.trim();
  if (str(flags, "api-url")) next.apiUrl = str(flags, "api-url");
  if (str(flags, "local-url")) next.localUrl = str(flags, "local-url");
  // check it before saving
  const conf = settings({ ...io.env, DICELOGIN_KEY: key }, { ...flags, key });
  await call({ base: conf.apiUrl, key, fetch: io.fetch, where: "cloud" }, "GET", "/profiles");
  const file = writeConfig(io.env, next);
  io.out(`Signed in. The key is saved in ${file} (only you can read it).`);
  return 0;
};

const readLine = async (stdin) => {
  let s = "";
  for await (const chunk of stdin) {
    s += chunk;
    const nl = s.indexOf("\n");
    if (nl >= 0) return s.slice(0, nl);
  }
  return s;
};


