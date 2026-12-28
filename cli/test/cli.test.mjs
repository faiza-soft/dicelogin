import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { parseArgs, list } from "../src/args.mjs";
import { parseProxy } from "../src/proxy.mjs";
import { profileInput, runProgress } from "../src/commands.mjs";
import { table } from "../src/format.mjs";
import { main } from "../src/main.mjs";

const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), "dicelogin-cli-"));

/** A fake API: records calls, answers from a table of "METHOD /path" → body */
const fakeApi = (answers) => {
  const calls = [];
  const fetch = async (url, init) => {
    const u = new URL(url);
    const key = `${init.method} ${u.pathname.replace(/^\/api\/v1/, "")}${u.search}`;
    calls.push({ key, url, auth: init.headers.Authorization, body: init.body ? JSON.parse(init.body) : undefined, headers: init.headers });
    const a = answers[key];
    if (!a) return new Response(JSON.stringify({ success: false, message: `no route ${key}` }), { status: 404 });
    const [status, body] = Array.isArray(a) ? a : [200, a];
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, fetch };
};

const run = async (argv, answers = {}, env = {}) => {
  const api = fakeApi(answers);
  const out = [];
  const err = [];
  const code = await main(argv, {
    env: { DICELOGIN_CONFIG_DIR: dir(), DICELOGIN_KEY: "dl_live_test", DICELOGIN_API_URL: "https://api.test/api/v1", ...env },
    out: (s) => out.push(s),
    err: (s) => err.push(s),
    stdin: (async function* () {})(),
    fetch: api.fetch,
  });
  return { code, out: out.join("\n"), err: err.join("\n"), calls: api.calls };
};

test("arguments: flags, values, repeats and switches", () => {
  const a = parseArgs(["profiles", "list", "--tag", "a", "--tag=b,c", "--json", "--name", "Shop {n}", "x"]);
  assert.deepEqual(a._, ["profiles", "list", "x"]);
  assert.equal(a.flags.json, true);
  assert.equal(a.flags.name, "Shop {n}");
  assert.deepEqual(list(a.flags, "tag"), ["a", "b", "c"]);
  // a switch never eats the next word
  assert.deepEqual(parseArgs(["profiles", "start", "--local", "#3"])._, ["profiles", "start", "#3"]);
});

test("proxy text in every common form", () => {
  assert.deepEqual(parseProxy("socks5://u%40x:p@1.2.3.4:1080"), { setting: "custom", type: "socks5", host: "1.2.3.4", port: 1080, username: "u@x", password: "p" });
  assert.deepEqual(parseProxy("1.2.3.4:8080"), { setting: "custom", type: "http", host: "1.2.3.4", port: 8080, username: null, password: null });
  assert.equal(parseProxy("h.example:3128:user:pass", "https").type, "https");
  assert.throws(() => parseProxy("ftp://h:21"), /Proxy type/);
  assert.throws(() => parseProxy("h:99999"), /host and port/);
  assert.throws(() => parseProxy("nonsense"), /Can't read/);
});

test("profile settings from flags", () => {
  const f = parseArgs(["--name", "A", "--os", "mac", "--browser", "dicefox", "--browser-version", "140", "--tag", "x,y", "--proxy", "1.2.3.4:80"]).flags;
  assert.deepEqual(profileInput(f), {
    name: "A",
    os: { type: "mac" },
    browser: { type: "firefox", version: 140, versionMode: "manual" },
    tags: ["x", "y"],
    proxy: { setting: "custom", type: "http", host: "1.2.3.4", port: 80, username: null, password: null },
  });
  assert.throws(() => profileInput(parseArgs(["--os", "beos"]).flags), /--os/);
});

test("table output stays on one line per row, without control characters", () => {
  const t = table([{ n: "evil\u001b[31mred\nname" }], [["name", (r) => r.n]]);
  assert.equal(t.split("\n").length, 2);
  assert.ok(!t.includes("\u001b"));
});

test("run progress", () => {
  assert.equal(runProgress({ finished: true, total: 3, counts: { done: 2, failed: 1 } }), "finished: 2 done, 1 failed");
  assert.equal(runProgress({ finished: false, total: 5, counts: { queued: 2, running: 1, done: 2 } }), "running: 2 of 5");
});

test("profiles list sends the key and filters by tag and group", async () => {
  const profiles = [
    { id: "a", number: 1, name: "Shop 1", browserType: "chromium", browserVersion: 158, os: "windows", tags: ["shop"], group: { id: "g", name: "Shops" } },
    { id: "b", number: 2, name: "Mail", browserType: "firefox", os: "mac", tags: [] },
  ];
  const r = await run(["profiles", "--tag", "shop", "--group", "shops"], { "GET /profiles": { success: true, profiles } });
  assert.equal(r.code, 0);
  assert.equal(r.calls[0].auth, "Bearer dl_live_test");
  assert.match(r.out, /Shop 1/);
  assert.doesNotMatch(r.out, /Mail/);
  const json = await run(["profiles", "list", "--json"], { "GET /profiles": { success: true, profiles } });
  assert.equal(JSON.parse(json.out).length, 2);
});

test("a profile number (#2) becomes its id", async () => {
  const r = await run(["profiles", "start", "#2", "--headless"], {
    "GET /profiles": { success: true, profiles: [{ id: "id-2", number: 2, name: "B" }] },
    "POST /profiles/id-2/launch": [202, { success: true, deviceName: "Office PC" }],
  });
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.calls[1].body, { headless: true });
  assert.match(r.out, /Office PC/);
});

test("--local starts the profile through the Local API and prints its address", async () => {
  const r = await run(["profiles", "start", "abc", "--local", "--pin", "1234"], {
    "POST /browser/start": { success: true, ws_endpoint: "ws://127.0.0.1:9333/devtools/browser/x", protocol: "cdp" },
  }, { DICELOGIN_LOCAL_URL: "http://127.0.0.1:17900/api/v1", DICELOGIN_LOCAL_KEY: "local-key" });
  assert.equal(r.code, 0, r.err);
  assert.equal(r.calls[0].url, "http://127.0.0.1:17900/api/v1/browser/start");
  assert.equal(r.calls[0].auth, "Bearer local-key");
  assert.deepEqual(r.calls[0].body, { profile_id: "abc", headless: false, force: false, pin: "1234" });
  assert.match(r.out, /ws:\/\/127\.0\.0\.1:9333/);
});

test("a profile with a PIN is unlocked first", async () => {
  const r = await run(["profiles", "get", "p1", "--pin", "0000"], {
    "POST /profiles/p1/pin/verify": { success: true, token: "t0k" },
    "GET /profiles/p1": { success: true, profile: { id: "p1" } },
  });
  assert.equal(r.code, 0, r.err);
  assert.equal(r.calls[1].headers["X-Profile-Unlock"], "t0k");
});

test("API errors and usage errors give their message and exit code", async () => {
  const denied = await run(["groups"], { "GET /groups": [403, { success: false, message: 'This API key doesn\'t have the "groups:read" permission.' }] });
  assert.equal(denied.code, 1);
  assert.match(denied.err, /groups:read/);
  const noKey = await run(["profiles"], {}, { DICELOGIN_KEY: "" });
  assert.equal(noKey.code, 1);
  assert.match(noKey.err, /dicelogin login/);
  const bad = await run(["profiles", "bulk-create", "--count", "900"]);
  assert.equal(bad.code, 2);
  const unknown = await run(["frobnicate"]);
  assert.equal(unknown.code, 2);
});

test("login checks the key, then saves it readable only by you", async () => {
  const conf = dir();
  const api = fakeApi({ "GET /profiles": { success: true, profiles: [] } });
  const out = [];
  const code = await main(["login", "--key", "dl_live_new"], {
    env: { DICELOGIN_CONFIG_DIR: conf, DICELOGIN_API_URL: "https://api.test/api/v1" },
    out: (s) => out.push(s),
    err: () => {},
    stdin: (async function* () {})(),
    fetch: api.fetch,
  });
  assert.equal(code, 0);
  assert.equal(api.calls[0].auth, "Bearer dl_live_new");
  const file = path.join(conf, "cli.json");
  assert.equal(JSON.parse(fs.readFileSync(file, "utf8")).key, "dl_live_new");
  if (process.platform !== "win32") assert.equal(fs.statSync(file).mode & 0o777, 0o600);
  // a key the API refuses isn't saved
  const conf2 = dir();
  const code2 = await main(["login", "--key", "dl_live_bad"], {
    env: { DICELOGIN_CONFIG_DIR: conf2, DICELOGIN_API_URL: "https://api.test/api/v1" },
    out: () => {},
    err: () => {},
    stdin: (async function* () {})(),
    fetch: fakeApi({ "GET /profiles": [401, { success: false, message: "Invalid API key" }] }).fetch,
  });
  assert.equal(code2, 1);
  assert.ok(!fs.existsSync(path.join(conf2, "cli.json")));
});

test("bulk create reads the proxy list file", async () => {
  const d = dir();
  const file = path.join(d, "proxies.txt");
  fs.writeFileSync(file, "1.2.3.4:80\n5.6.7.8:80\n");
  const r = await run(["profiles", "bulk-create", "--count", "2", "--name", "Shop {n}", "--proxies", file, "--os", "linux"], {
    "POST /profiles/bulk-create": [201, { success: true, created: [{}, {}], failed: [] }],
  });
  assert.equal(r.code, 0, r.err);
  assert.deepEqual(r.calls[0].body, { count: 2, namePattern: "Shop {n}", proxies: { mode: "list", list: "1.2.3.4:80\n5.6.7.8:80\n" }, settings: { os: { type: "linux" } } });
  assert.match(r.out, /Created 2 profiles/);
});
