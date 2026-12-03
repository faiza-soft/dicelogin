// Your own automation scripts (Node.js, e.g. Puppeteer / Playwright) — kept in a folder on this computer
// only; they're never uploaded. A task runs one against an open profile:
//  - in a separate Node process (DiceLogin's own Electron in Node mode) with Node's permission model:
//    it may read and write only the scripts folder, and can't start other programs
//  - environment: DICELOGIN_WS_ENDPOINT, DICELOGIN_PROTOCOL (cdp | webDriverBiDi), DICELOGIN_PROFILE,
//    DICELOGIN_VARS, DICELOGIN_OUTPUT_DIR — no DiceLogin passwords or tokens
//  - a time limit; output is kept (the last 64 KB)
//  - a line "DICELOGIN_RESULT {json}" becomes the task's result
import { app, ipcMain, shell } from "electron";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { isTrustedSender } from "./origins";

export const scriptsDir = () => path.join(app.getPath("userData"), "scripts");
const NAME_RE = /^[\w .-]{1,80}\.(m?js|cjs)$/;
const MAX_LOG = 64 * 1024;

const EXAMPLE = `// DiceLogin script example — runs with an open profile.
// Install puppeteer-core in this folder first:  npm install puppeteer-core
const puppeteer = require("puppeteer-core");

(async () => {
  const profile = JSON.parse(process.env.DICELOGIN_PROFILE);
  const browser = await puppeteer.connect({
    browserWSEndpoint: process.env.DICELOGIN_WS_ENDPOINT,
    protocol: process.env.DICELOGIN_PROTOCOL === "webDriverBiDi" ? "webDriverBiDi" : "cdp",
    defaultViewport: null,
  });
  const page = await browser.newPage();
  await page.goto("https://example.com");
  const title = await page.title();
  console.log(profile.name, "→", title);
  // the task's result in DiceLogin
  console.log("DICELOGIN_RESULT " + JSON.stringify({ title }));
  await page.close();
  await browser.disconnect();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
`;

export const ensureScriptsDir = () => {
  const dir = scriptsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(path.join(dir, "output"), { recursive: true });
    fs.writeFileSync(path.join(dir, "example.js"), EXAMPLE, "utf8");
  }
  fs.mkdirSync(path.join(dir, "output"), { recursive: true });
  return dir;
};

export const listScripts = () => {
  const dir = ensureScriptsDir();
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && NAME_RE.test(e.name))
    .map((e) => {
      const st = fs.statSync(path.join(dir, e.name));
      return { name: e.name, size: st.size, modifiedAt: st.mtime.toISOString() };
    });
};

const running = new Map<string, () => void>(); // taskId → kill

export type ScriptRun = {
  taskId: string;
  name: string;
  wsEndpoint: string;
  protocol: string;
  profile: { id: string; name: string };
  vars: Record<string, string>;
  timeoutMs: number;
};

/** Run a script; resolves when it ends (never rejects) */
export const runScript = (r: ScriptRun) =>
  new Promise<{ ok: boolean; log: string; result: Record<string, unknown> | null; error: string | null }>((resolve) => {
    if (!NAME_RE.test(r.name)) return resolve({ ok: false, log: "", result: null, error: "Not a script name." });
    // the real path: Node's permission check follows symlinks (macOS temp folders live under /var → /private/var)
    const dir = fs.realpathSync(ensureScriptsDir());
    const file = path.join(dir, r.name);
    if (!fs.existsSync(file)) return resolve({ ok: false, log: "", result: null, error: `${r.name} isn't in the scripts folder on this computer.` });
    const outDir = path.join(dir, "output");

    const child = spawn(
      process.execPath,
      ["--permission", `--allow-fs-read=${dir}`, `--allow-fs-write=${dir}`, file],
      {
        cwd: dir,
        windowsHide: true,
        env: {
          ELECTRON_RUN_AS_NODE: "1",
          SystemRoot: process.env.SystemRoot ?? "C:\\Windows",
          PATH: process.env.PATH ?? "",
          TEMP: outDir,
          TMP: outDir,
          DICELOGIN_WS_ENDPOINT: r.wsEndpoint,
          DICELOGIN_PROTOCOL: r.protocol,
          DICELOGIN_PROFILE: JSON.stringify(r.profile),
          DICELOGIN_VARS: JSON.stringify(r.vars),
          DICELOGIN_OUTPUT_DIR: outDir,
        } as unknown as NodeJS.ProcessEnv,
      },
    );
    let log = "";
    let result: Record<string, unknown> | null = null;
    const take = (chunk: Buffer) => {
      const text = chunk.toString("utf8");
      for (const line of text.split(/\r?\n/)) {
        if (line.startsWith("DICELOGIN_RESULT ")) {
          try {
            const v = JSON.parse(line.slice(17));
            if (v && typeof v === "object" && !Array.isArray(v)) result = v;
          } catch {
            /* not JSON — just output */
          }
        }
      }
      log = (log + text).slice(-MAX_LOG);
    };
    child.stdout.on("data", take);
    child.stderr.on("data", take);
    let why: string | null = null;
    const kill = (reason: string) => {
      why = reason;
      child.kill();
    };
    running.set(r.taskId, () => kill("Cancelled"));
    const timer = setTimeout(() => kill(`Stopped after ${Math.round(r.timeoutMs / 60000)} min (time limit)`), r.timeoutMs);
    child.on("error", (err) => {
      why = err.message;
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      running.delete(r.taskId);
      const ok = !why && code === 0;
      resolve({ ok, log, result, error: ok ? null : (why ?? `The script ended with code ${code}`) });
    });
  });

export const cancelScript = (taskId: string) => running.get(taskId)?.();

export function registerScriptsIpc() {
  ipcMain.handle("scripts:list", (event) => (isTrustedSender(event) ? { ok: true, data: { dir: ensureScriptsDir(), scripts: listScripts() } } : null));
  ipcMain.handle("scripts:open-folder", async (event) => {
    if (!isTrustedSender(event)) return null;
    return shell.openPath(ensureScriptsDir());
  });
}
