// DiceCore engines: official "Chrome for Testing" builds, one folder per version, so a profile set to
// Chrome 146 really runs 146 (its user-agent, Client Hints and behaviour all agree).
// https://github.com/GoogleChromeLabs/chrome-for-testing
import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";
import { cftExecutable, cftPlatform, hostOs } from "./platform";
import fs from "fs";
import https from "https";
import os from "os";
import path from "path";
import extract from "extract-zip";
import { isTrustedSender } from "./origins";

const MILESTONES_URL = "https://googlechromelabs.github.io/chrome-for-testing/latest-versions-per-milestone-with-downloads.json";
const CHANNELS_URL = "https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions.json";
const OFFER = 10; // stable and the 9 before it
const VERSION_RE = /^\d+\.\d+\.\d+\.\d+$/;

export type AvailableEngine = { major: number; version: string; url: string; stable: boolean };
export type InstalledEngine = { major: number; version: string; exe: string; sizeMb: number };

let enginesDir = "";
/** Set once from main (app userData) — tests pass their own folder */
export const setEnginesDir = (dir: string) => {
  enginesDir = dir;
};
const root = () => {
  if (!enginesDir) throw new Error("Engines folder not set.");
  return enginesDir;
};

const getJson = (url: string) =>
  new Promise<unknown>((resolve, reject) => {
    https
      .get(url, { headers: { "User-Agent": "DiceLogin" }, timeout: 15000 }, (res) => {
        if ((res.statusCode ?? 0) >= 400) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => (body += c));
        res.on("end", () => {
          try {
            resolve(JSON.parse(body));
          } catch {
            reject(new Error("Bad answer from Google"));
          }
        });
      })
      .on("error", reject)
      .on("timeout", function (this: { destroy: (e: Error) => void }) {
        this.destroy(new Error("Timed out"));
      });
  });

let availableCache: { at: number; list: AvailableEngine[] } | null = null;

/** Stable and a few versions before it, newest first */
export const listAvailable = async (): Promise<AvailableEngine[]> => {
  if (availableCache && Date.now() - availableCache.at < 60 * 60 * 1000) return availableCache.list;
  const [m, c] = (await Promise.all([getJson(MILESTONES_URL), getJson(CHANNELS_URL)])) as [
    { milestones: Record<string, { version: string; downloads: { chrome?: { platform: string; url: string }[] } }> },
    { channels: { Stable: { version: string } } },
  ];
  const stable = Number(c.channels.Stable.version.split(".")[0]);
  const list: AvailableEngine[] = [];
  for (let major = stable; major > stable - OFFER; major--) {
    const entry = m.milestones[String(major)];
    const url = entry?.downloads.chrome?.find((d) => d.platform === cftPlatform())?.url;
    if (entry && url && url.startsWith("https://storage.googleapis.com/chrome-for-testing-public/")) {
      list.push({ major, version: entry.version, url, stable: major === stable });
    }
  }
  availableCache = { at: Date.now(), list };
  return list;
};

const dirSizeMb = (dir: string) => {
  let total = 0;
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else total += fs.statSync(p).size;
    }
  };
  try {
    walk(dir);
  } catch {
    /* partly removed */
  }
  return Math.round(total / 1024 / 1024);
};

export const listInstalled = (withSize = false): InstalledEngine[] => {
  if (!enginesDir || !fs.existsSync(enginesDir)) return [];
  return fs
    .readdirSync(enginesDir)
    .filter((v) => VERSION_RE.test(v))
    .map((version) => ({ version, exe: path.join(enginesDir, version, cftExecutable()) }))
    .filter((e) => fs.existsSync(e.exe))
    .map((e) => ({ ...e, major: Number(e.version.split(".")[0]), sizeMb: withSize ? dirSizeMb(path.join(enginesDir, e.version)) : 0 }))
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
};

/** chrome.exe of an installed engine with this major version (newest build), or null */
export const engineFor = (major: number) => listInstalled().find((e) => e.major === major) ?? null;

/** Version of an engine exe inside our folder (the folder is named after it) */
export const engineVersionOfExe = (exe: string) => {
  if (!enginesDir) return null;
  const rel = path.relative(enginesDir, exe);
  if (rel.startsWith("..") || path.isAbsolute(rel)) return null;
  const v = rel.split(path.sep)[0];
  return VERSION_RE.test(v) ? v : null;
};

const download = (url: string, file: string, onProgress: (pct: number) => void) =>
  new Promise<void>((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "DiceLogin" } }, (res) => {
      if ((res.statusCode ?? 0) >= 300) {
        res.resume();
        reject(new Error(`Download failed (${res.statusCode})`));
        return;
      }
      const total = Number(res.headers["content-length"] ?? 0);
      let got = 0;
      let last = -1;
      const out = fs.createWriteStream(file);
      res.on("data", (c: Buffer) => {
        got += c.length;
        const pct = total ? Math.floor((got / total) * 100) : 0;
        if (pct !== last) {
          last = pct;
          onProgress(pct);
        }
      });
      res.pipe(out);
      out.on("finish", () => resolve());
      out.on("error", reject);
      res.on("error", reject);
    });
    req.setTimeout(10 * 60 * 1000, () => req.destroy(new Error("Download timed out")));
    req.on("error", reject);
  });

const installing = new Map<number, Promise<InstalledEngine>>();

export const installEngine = (major: number, onProgress: (p: { major: number; stage: "download" | "extract"; percent: number }) => void = () => {}) => {
  const running = installing.get(major);
  if (running) return running;
  const job = (async () => {
    const offer = (await listAvailable()).find((a) => a.major === major);
    if (!offer) throw new Error(`Chrome ${major} isn't offered.`);
    const done = engineFor(major);
    if (done && done.version === offer.version) return done;

    fs.mkdirSync(root(), { recursive: true });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dl-engine-"));
    try {
      const zip = path.join(tmp, "chrome.zip");
      await download(offer.url, zip, (percent) => onProgress({ major, stage: "download", percent }));
      onProgress({ major, stage: "extract", percent: 0 });
      const staging = path.join(root(), `.${offer.version}.part`);
      fs.rmSync(staging, { recursive: true, force: true });
      await extract(zip, { dir: staging });
      const program = path.join(staging, cftExecutable());
      if (!fs.existsSync(program)) throw new Error("The download didn't contain Chrome.");
      // zips don't always keep the "can run" flag on macOS / Linux
      if (hostOs() !== "windows") fs.chmodSync(program, 0o755);
      const target = path.join(root(), offer.version);
      fs.rmSync(target, { recursive: true, force: true });
      fs.renameSync(staging, target);
      onProgress({ major, stage: "extract", percent: 100 });
      // older builds of the same major are replaced
      for (const old of listInstalled().filter((e) => e.major === major && e.version !== offer.version)) removeEngine(old.version);
      return listInstalled(true).find((e) => e.version === offer.version)!;
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  })();
  installing.set(major, job);
  void job.finally(() => installing.delete(major)).catch(() => undefined);
  return job;
};

export const removeEngine = (version: string) => {
  if (!VERSION_RE.test(version)) throw new Error("Invalid version.");
  fs.rmSync(path.join(root(), version), { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
};

// ─── IPC ─────────────────────────────────────────────────────

const guarded =
  <T>(fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!isTrustedSender(event)) return { ok: false as const, error: "Not allowed." };
    try {
      return { ok: true as const, data: await fn(event, ...args) };
    } catch (err) {
      return { ok: false as const, error: (err as Error).message };
    }
  };

export function registerEnginesIpc(dir: string) {
  setEnginesDir(dir);
  ipcMain.handle("engines:list", guarded(async () => ({ installed: listInstalled(true), available: await listAvailable().catch(() => []) })));
  ipcMain.handle(
    "engines:install",
    guarded(async (event, major) => {
      const win = BrowserWindow.fromWebContents(event.sender);
      return installEngine(Number(major), (p) => win?.webContents.send("engines:progress", p));
    }),
  );
  ipcMain.handle("engines:remove", guarded((_e, version) => removeEngine(String(version))));
}
