// Browser engines DiceLogin downloads and keeps up to date by itself — nothing to install on the computer:
//   DiceCore → official "Chrome for Testing" builds (https://github.com/GoogleChromeLabs/chrome-for-testing); and its
//              stealth engine, DiceLogin's own Chromium from GitHub (ownEngine.ts), for Auto when it's turned on
//   DiceFox  → official Firefox builds from archive.mozilla.org (checked against Mozilla's SHA512SUMS); and its
//              stealth engine, Camoucat from GitHub (checked against GitHub's SHA-256), for Auto (stealthFox.ts)
// One folder per version, so a profile set to version N really runs N (user-agent, Client Hints and
// behaviour all agree). DiceCore lives in <engines>/<version>, DiceFox in <engines>/firefox/<version>.
import { BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";
import { spawn } from "child_process";
import crypto from "crypto";
import fs from "fs";
import https from "https";
import os from "os";
import path from "path";
import extract from "extract-zip";
import { cftExecutable, cftPlatform, hostOs } from "./platform";
import { isTrustedSender } from "./origins";
import { installFirefoxScript } from "./firefoxDock";
import { OWN_REPO, isOwnVersion, pickOwnRelease } from "./ownEngine";
import { STEALTH_REPO, isStealthVersion, pickStealthRelease, stealthExecutable, type StealthOffer } from "./stealthFox";

export type EngineKind = "chromium" | "firefox";
export type AvailableEngine = { major: number; version: string; url: string; stable: boolean };
export type InstalledEngine = { major: number; version: string; exe: string; sizeMb: number; stealth?: boolean };
export type EngineProgress = { engine: EngineKind; major: number; stage: "download" | "extract" | "failed"; percent: number; stealth?: boolean };

const CFT_MILESTONES = "https://googlechromelabs.github.io/chrome-for-testing/latest-versions-per-milestone-with-downloads.json";
const CFT_CHANNELS = "https://googlechromelabs.github.io/chrome-for-testing/last-known-good-versions.json";
const FX_VERSIONS = "https://product-details.mozilla.org/1.0/firefox_versions.json";
const FX_RELEASES = "https://product-details.mozilla.org/1.0/firefox.json";
const FX_ARCHIVE = "https://archive.mozilla.org/pub/firefox/releases";
const OFFER = 10; // stable and the 9 before it

const VERSION_RE: Record<EngineKind, RegExp> = { chromium: /^\d+\.\d+\.\d+\.\d+(-dice\.\d+)?$/, firefox: /^\d+\.\d+((\.\d+)|(-beta\.\d+))?$/ };

let enginesDir = "";
/** Set once from main (app userData) — tests pass their own folder */
export const setEnginesDir = (dir: string) => {
  enginesDir = dir;
};
const rootOf = (engine: EngineKind) => {
  if (!enginesDir) throw new Error("Engines folder not set.");
  return engine === "firefox" ? path.join(enginesDir, "firefox") : enginesDir;
};

// ─── Fetching ────────────────────────────────────────────────

const get = (url: string, timeout = 20000) =>
  new Promise<string>((resolve, reject) => {
    https
      .get(url, { headers: { "User-Agent": "DiceLogin" }, timeout }, (res) => {
        if ((res.statusCode ?? 0) >= 400) {
          res.resume();
          reject(new Error(`HTTP ${res.statusCode}`));
          return;
        }
        let body = "";
        res.setEncoding("utf8");
        res.on("data", (c: string) => (body += c));
        res.on("end", () => resolve(body));
      })
      .on("error", reject)
      .on("timeout", function (this: { destroy: (e: Error) => void }) {
        this.destroy(new Error("Timed out"));
      });
  });
const getJson = async (url: string) => {
  const body = await get(url);
  try {
    return JSON.parse(body) as unknown;
  } catch {
    throw new Error("Bad answer from the download server");
  }
};

/** Stream to a file; resolves with the file's SHA-512 (hex), or the hash asked for */
const download = (url: string, file: string, onProgress: (pct: number) => void, redirects = 3, algorithm = "sha512") =>
  new Promise<string>((resolve, reject) => {
    const req = https.get(url, { headers: { "User-Agent": "DiceLogin" } }, (res) => {
      const status = res.statusCode ?? 0;
      if (status >= 300 && status < 400 && res.headers.location && redirects > 0) {
        res.resume();
        download(new URL(res.headers.location, url).toString(), file, onProgress, redirects - 1, algorithm).then(resolve, reject);
        return;
      }
      if (status >= 300) {
        res.resume();
        reject(new Error(`Download failed (${status})`));
        return;
      }
      const total = Number(res.headers["content-length"] ?? 0);
      const hash = crypto.createHash(algorithm);
      let got = 0;
      let last = -1;
      const out = fs.createWriteStream(file);
      res.on("data", (c: Buffer) => {
        got += c.length;
        hash.update(c);
        const pct = total ? Math.floor((got / total) * 100) : 0;
        if (pct !== last) {
          last = pct;
          onProgress(pct);
        }
      });
      res.pipe(out);
      out.on("finish", () => (total && got !== total ? reject(new Error("The download was cut off.")) : resolve(hash.digest("hex"))));
      out.on("error", reject);
      res.on("error", reject);
    });
    req.setTimeout(10 * 60 * 1000, () => req.destroy(new Error("Download timed out")));
    req.on("error", reject);
  });

/**
 * Try a network step again when it fails (a dropped connection, a cut-off or damaged download):
 * `tries` attempts in all, waiting `waits[i]` ms before attempt i + 2. Errors marked `final` aren't retried.
 */
export const withRetries = async <T>(
  step: (attempt: number) => Promise<T>,
  { tries = 3, waits = [2000, 5000], onRetry = () => {} }: { tries?: number; waits?: number[]; onRetry?: (err: Error, attempt: number) => void } = {},
): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await step(attempt);
    } catch (err) {
      const e = err as Error & { final?: boolean };
      if (e.final || attempt >= tries) throw e;
      onRetry(e, attempt);
      await new Promise((r) => setTimeout(r, waits[Math.min(attempt - 1, waits.length - 1)] ?? 0));
    }
  }
};
const finalError = (message: string) => Object.assign(new Error(message), { final: true });

/** Run a program; it is stopped if it takes longer than 5 minutes (it must never wait for anyone) */
const run = (cmd: string, args: string[], opts: { cwd?: string; verbatim?: boolean } = {}) =>
  new Promise<void>((resolve, reject) => {
    const p = spawn(cmd, args, { stdio: "ignore", windowsHide: true, cwd: opts.cwd, windowsVerbatimArguments: opts.verbatim });
    const timer = setTimeout(() => {
      p.kill();
      reject(new Error(`${path.basename(cmd)} took too long`));
    }, 5 * 60 * 1000);
    p.on("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
    p.on("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve();
      else reject(new Error(`${path.basename(cmd)} failed (${code})`));
    });
  });

// ─── What can be downloaded ──────────────────────────────────

const availableCache: Partial<Record<EngineKind, { at: number; list: AvailableEngine[] }>> = {};

const chromeAvailable = async (): Promise<AvailableEngine[]> => {
  const [m, c] = (await Promise.all([getJson(CFT_MILESTONES), getJson(CFT_CHANNELS)])) as [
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
  return list;
};

type FxRelease = { version: string; category: string; date: string };

/** The newest release of each Firefox major (no betas / ESR), newest first */
export const firefoxMajors = (releases: FxRelease[], stableVersion: string, count = OFFER) => {
  const stable = Number(stableVersion.split(".")[0]);
  const newest = new Map<number, FxRelease>();
  for (const r of releases) {
    if (r.category !== "major" && r.category !== "stability") continue;
    if (!VERSION_RE.firefox.test(r.version)) continue;
    const major = Number(r.version.split(".")[0]);
    if (major > stable || major <= stable - count) continue;
    const had = newest.get(major);
    if (!had || r.version.localeCompare(had.version, undefined, { numeric: true }) > 0) newest.set(major, r);
  }
  // the stable one is exactly what Mozilla calls the latest
  if (newest.has(stable)) newest.set(stable, { ...newest.get(stable)!, version: stableVersion });
  return [...newest.entries()].sort((a, b) => b[0] - a[0]).map(([major, r]) => ({ major, version: r.version, stable: major === stable }));
};

const firefoxAvailable = async (): Promise<AvailableEngine[]> => {
  const [v, r] = (await Promise.all([getJson(FX_VERSIONS), getJson(FX_RELEASES)])) as [
    { LATEST_FIREFOX_VERSION: string },
    { releases: Record<string, FxRelease> },
  ];
  return firefoxMajors(Object.values(r.releases), v.LATEST_FIREFOX_VERSION).map((e) => ({ ...e, url: `${FX_ARCHIVE}/${e.version}/` }));
};

const stealthCache: Partial<Record<EngineKind, { at: number; offer: StealthOffer | null }>> = {};

/** The stealth engine to download (null: none for this computer, or GitHub didn't answer) */
export const stealthAvailable = async (engine: EngineKind = "firefox"): Promise<StealthOffer | null> => {
  const cached = stealthCache[engine];
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.offer;
  const releases = (await getJson(`https://api.github.com/repos/${engine === "firefox" ? STEALTH_REPO : OWN_REPO}/releases?per_page=30`)) as Parameters<typeof pickStealthRelease>[0];
  const offer = Array.isArray(releases) ? (engine === "firefox" ? pickStealthRelease(releases) : pickOwnRelease(releases)) : null;
  stealthCache[engine] = { at: Date.now(), offer };
  return offer;
};

/** Ask the download servers again at the next look, instead of using the last hour's answer */
export const forgetAvailable = () => {
  delete availableCache.chromium;
  delete availableCache.firefox;
  delete stealthCache.chromium;
  delete stealthCache.firefox;
};

export const listAvailable = async (engine: EngineKind = "chromium"): Promise<AvailableEngine[]> => {
  const cached = availableCache[engine];
  if (cached && Date.now() - cached.at < 60 * 60 * 1000) return cached.list;
  const list = engine === "firefox" ? await firefoxAvailable() : await chromeAvailable();
  availableCache[engine] = { at: Date.now(), list };
  return list;
};

// ─── What is installed ───────────────────────────────────────

/** The program inside an installed DiceFox folder */
export const firefoxExecutable = () =>
  hostOs() === "windows"
    ? path.join("core", "firefox.exe")
    : hostOs() === "mac"
      ? path.join("Firefox.app", "Contents", "MacOS", "firefox")
      : path.join("firefox", "firefox");

const executableOf = (engine: EngineKind, version: string) =>
  engine === "firefox" ? (isStealthVersion(version) ? stealthExecutable() : firefoxExecutable()) : cftExecutable();

const dirSizeMb = (dir: string) => {
  let total = 0;
  const walk = (d: string) => {
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      const p = path.join(d, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.isFile()) total += fs.statSync(p).size;
    }
  };
  try {
    walk(dir);
  } catch {
    /* partly removed */
  }
  return Math.round(total / 1024 / 1024);
};

export const listInstalled = (withSize = false, engine: EngineKind = "chromium"): InstalledEngine[] => {
  if (!enginesDir) return [];
  const root = rootOf(engine);
  if (!fs.existsSync(root)) return [];
  return fs
    .readdirSync(root)
    .filter((v) => VERSION_RE[engine].test(v))
    .map((version) => ({ version, exe: path.join(root, version, executableOf(engine, version)) }))
    .filter((e) => fs.existsSync(e.exe))
    .map((e) => ({
      ...e,
      major: Number(e.version.split(".")[0]),
      sizeMb: withSize ? dirSizeMb(path.join(root, e.version)) : 0,
      ...(isStealthVersion(e.version) || isOwnVersion(e.version) ? { stealth: true } : {}),
    }))
    .sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }));
};

/** The installed engine with this major version (newest build), or null — a stock one: a version chosen by hand */
export const engineFor = (major: number, engine: EngineKind = "chromium") => listInstalled(false, engine).find((e) => e.major === major && !e.stealth) ?? null;

/** The newest stealth engine here, or null */
export const stealthInstalled = (engine: EngineKind = "firefox") => listInstalled(false, engine).find((e) => e.stealth) ?? null;

/** Version of an engine program inside our folder (the folder is named after it) */
export const engineVersionOfExe = (exe: string) => {
  if (!enginesDir) return null;
  for (const engine of ["firefox", "chromium"] as const) {
    const rel = path.relative(rootOf(engine), exe);
    if (rel.startsWith("..") || path.isAbsolute(rel)) continue;
    const v = rel.split(path.sep)[0];
    if (VERSION_RE[engine].test(v)) return v;
  }
  return null;
};

// ─── When each engine was last used (old ones are removed) ───

const usageFile = () => path.join(enginesDir, "usage.json");
const readUsage = (): Record<string, number> => {
  try {
    return JSON.parse(fs.readFileSync(usageFile(), "utf8")) as Record<string, number>;
  } catch {
    return {};
  }
};
export const markUsed = (engine: EngineKind, version: string) => {
  if (!enginesDir) return;
  try {
    fs.mkdirSync(enginesDir, { recursive: true });
    fs.writeFileSync(usageFile(), JSON.stringify({ ...readUsage(), [`${engine}/${version}`]: Date.now() }), "utf8");
  } catch {
    /* only used for cleaning up */
  }
};
export const lastUsed = (engine: EngineKind, version: string) => {
  const used = readUsage()[`${engine}/${version}`];
  if (used) return used;
  try {
    return fs.statSync(path.join(rootOf(engine), version)).mtimeMs; // installed, never opened
  } catch {
    return 0;
  }
};

// ─── Installing ──────────────────────────────────────────────

const listeners = new Set<(p: EngineProgress) => void>();
/** Every window hears about downloads, also the ones started in the background */
export const onEngineProgress = (fn: (p: EngineProgress) => void) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};
const report = (p: EngineProgress) => {
  for (const fn of listeners) fn(p);
};

/** Firefox doesn't update or phone home by itself — DiceLogin chooses the version */
const FIREFOX_POLICIES = {
  policies: {
    DisableAppUpdate: true,
    DisableTelemetry: true,
    DisableFirefoxStudies: true,
    DisableDefaultBrowserAgent: true,
    DontCheckDefaultBrowser: true,
    OverrideFirstRunPage: "",
    OverridePostUpdatePage: "",
  },
};

/** The Firefox download for this computer, and its SHA-512 from Mozilla's list */
const firefoxDownload = async (version: string) => {
  const sums = await get(`${FX_ARCHIVE}/${version}/SHA512SUMS`, 60000);
  const os_ = hostOs();
  const want =
    os_ === "windows"
      ? [`win64/en-US/Firefox Setup ${version}.exe`]
      : os_ === "mac"
        ? [`mac/en-US/Firefox ${version}.dmg`]
        : [process.arch === "arm64" ? "linux-aarch64" : "linux-x86_64"].flatMap((dir) => [
            `${dir}/en-US/firefox-${version}.tar.xz`,
            `${dir}/en-US/firefox-${version}.tar.bz2`,
          ]);
  for (const name of want) {
    const line = sums.split("\n").find((l) => l.trim().endsWith(`  ${name}`));
    const sha = line?.trim().split(/\s+/)[0];
    if (sha && /^[0-9a-f]{128}$/.test(sha)) return { url: `${FX_ARCHIVE}/${version}/${name.split("/").map(encodeURIComponent).join("/")}`, sha, name };
  }
  throw finalError(`Firefox ${version} isn't available for this computer.`);
};

/** Unpack a Firefox download into `dir` — nothing is installed on the computer */
const unpackFirefox = async (file: string, dir: string) => {
  fs.mkdirSync(dir, { recursive: true });
  const os_ = hostOs();
  if (os_ === "windows") {
    // The full installer can just unpack its files (no install, no registry). It can't read a quoted
    // /ExtractDir, and a path with a space (C:\Users\John Smith\…) makes it start a real install instead,
    // so it runs next to `dir` with only short names that have no spaces.
    const cwd = path.dirname(dir);
    const setup = `.setup-${path.basename(dir)}.exe`;
    if (/\s/.test(setup)) throw new Error("Unexpected engine folder name.");
    fs.copyFileSync(file, path.join(cwd, setup));
    try {
      await run(`./${setup}`, [`/ExtractDir=${path.basename(dir)}`], { cwd, verbatim: true });
    } finally {
      fs.rmSync(path.join(cwd, setup), { force: true, maxRetries: 3, retryDelay: 300 });
    }
  } else if (os_ === "mac") {
    const mount = fs.mkdtempSync(path.join(os.tmpdir(), "dl-fxmount-"));
    await run("hdiutil", ["attach", "-nobrowse", "-readonly", "-noautoopen", "-mountpoint", mount, file]);
    try {
      await run("ditto", [path.join(mount, "Firefox.app"), path.join(dir, "Firefox.app")]);
    } finally {
      await run("hdiutil", ["detach", mount, "-force"]).catch(() => undefined);
      fs.rmSync(mount, { recursive: true, force: true });
    }
    await run("xattr", ["-dr", "com.apple.quarantine", path.join(dir, "Firefox.app")]).catch(() => undefined);
  } else {
    await run("tar", ["-xf", file, "-C", dir]);
  }
  const program = path.join(dir, firefoxExecutable());
  if (!fs.existsSync(program)) throw new Error("The download didn't contain Firefox.");
  const distribution =
    os_ === "mac" ? path.join(dir, "Firefox.app", "Contents", "Resources", "distribution") : path.join(path.dirname(program), "distribution");
  fs.mkdirSync(distribution, { recursive: true });
  fs.writeFileSync(path.join(distribution, "policies.json"), JSON.stringify(FIREFOX_POLICIES, null, 2), "utf8");
  // the profile's number on the Dock icon (macOS), phone profiles as a phone
  installFirefoxScript(os_ === "mac" ? path.join(dir, "Firefox.app", "Contents", "Resources") : path.dirname(program));
};

const installing = new Map<string, Promise<InstalledEngine>>();

/** Download and unpack an engine (the newest build of `major`); several callers share one download */
export const installEngine = (
  major: number,
  onProgress: (p: EngineProgress) => void = () => {},
  engine: EngineKind = "chromium",
): Promise<InstalledEngine> => {
  const key = `${engine}/${major}`;
  const running = installing.get(key);
  if (running) return running;
  const name = engine === "firefox" ? "DiceFox" : "DiceCore";
  const progress = (p: Omit<EngineProgress, "engine" | "major">) => {
    const full = { engine, major, ...p };
    onProgress(full);
    report(full);
  };
  const job = (async () => {
    const offer = (await listAvailable(engine)).find((a) => a.major === major);
    if (!offer) throw new Error(`${name} ${major} isn’t available to download — choose one of the last ${OFFER} versions, or Auto.`);
    const done = engineFor(major, engine);
    if (done && done.version === offer.version) return done;

    const root = rootOf(engine);
    fs.mkdirSync(root, { recursive: true });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dl-engine-"));
    const staging = path.join(root, `.${offer.version}.part`);
    const retried = (err: Error, attempt: number) => console.warn(`[engines] ${name} ${offer.version}: download attempt ${attempt} failed (${err.message}), trying again`);
    try {
      fs.rmSync(staging, { recursive: true, force: true });
      if (engine === "firefox") {
        const file = await withRetries(
          async () => {
            const dl = await firefoxDownload(offer.version);
            const file = path.join(tmp, path.basename(dl.name));
            const sha = await download(dl.url, file, (percent) => progress({ stage: "download", percent }));
            if (sha !== dl.sha) throw new Error("The download was damaged (its checksum doesn't match Mozilla's). Try again.");
            return file;
          },
          { onRetry: retried },
        );
        progress({ stage: "extract", percent: 0 });
        await unpackFirefox(file, staging);
      } else {
        const zip = path.join(tmp, "chrome.zip");
        await withRetries(() => download(offer.url, zip, (percent) => progress({ stage: "download", percent })), { onRetry: retried });
        progress({ stage: "extract", percent: 0 });
        await extract(zip, { dir: staging });
        const program = path.join(staging, cftExecutable());
        if (!fs.existsSync(program)) throw new Error("The download didn't contain Chrome.");
        // zips don't always keep the "can run" flag on macOS / Linux
        if (hostOs() !== "windows") fs.chmodSync(program, 0o755);
      }
      const target = path.join(root, offer.version);
      fs.rmSync(target, { recursive: true, force: true });
      fs.renameSync(staging, target);
      if (engine === "chromium") await grantSandboxAccess(path.join(target, path.dirname(cftExecutable())));
      progress({ stage: "extract", percent: 100 });
      removeReplaced(engine);
      return listInstalled(true, engine).find((e) => e.version === offer.version)!;
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
      throw err;
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
    }
  })();
  installing.set(key, job);
  void job.finally(() => installing.delete(key)).catch(() => report({ engine, major, stage: "failed", percent: 0 }));
  return job;
};

/** Camoucat: make it runnable, and give it DiceLogin's settings */
const prepareStealthFox = async (staging: string) => {
  const program = path.join(staging, stealthExecutable());
  if (!fs.existsSync(program)) throw new Error("The download didn't contain the stealth DiceFox engine.");
  const resources = hostOs() === "mac" ? path.join(staging, "Camoucat.app", "Contents", "Resources") : path.dirname(program);
  if (hostOs() !== "windows") {
    fs.chmodSync(program, 0o755);
    if (fs.existsSync(path.join(staging, "camoucat-bin"))) fs.chmodSync(path.join(staging, "camoucat-bin"), 0o755);
    if (hostOs() === "mac") await run("xattr", ["-dr", "com.apple.quarantine", path.join(staging, "Camoucat.app")]).catch(() => undefined);
  }
  const distribution = path.join(resources, "distribution");
  fs.mkdirSync(distribution, { recursive: true });
  fs.writeFileSync(path.join(distribution, "policies.json"), JSON.stringify(FIREFOX_POLICIES, null, 2), "utf8");
  installFirefoxScript(resources);
};

/** Our own Chromium: its zip has one folder, which gets the name the other DiceCore engines use */
export const prepareOwnCore = (staging: string) => {
  const program = path.join(staging, cftExecutable());
  const top = fs.readdirSync(staging).find((d) => fs.existsSync(path.join(staging, d, path.basename(program))));
  if (top && !fs.existsSync(program)) fs.renameSync(path.join(staging, top), path.dirname(program));
  if (!fs.existsSync(program) || !fs.existsSync(path.join(path.dirname(program), "dicelogin-engine.json"))) throw new Error("The download didn't contain the stealth DiceCore engine.");
};

/** Download and unpack a stealth engine (DiceFox: about 1.3 GB, fonts of all three systems come with it; DiceCore: about 200 MB) */
export const installStealth = (onProgress: (p: EngineProgress) => void = () => {}, engine: EngineKind = "firefox"): Promise<InstalledEngine> => {
  const key = `${engine}/stealth`;
  const name = `stealth ${engine === "firefox" ? "DiceFox" : "DiceCore"}`;
  const running = installing.get(key);
  if (running) return running;
  const job = (async () => {
    const offer = await stealthAvailable(engine);
    if (!offer) throw new Error(`The ${name} engine isn't available for this computer.`);
    const have = stealthInstalled(engine);
    if (have?.version === offer.version) return have;
    const progress = (p: Omit<EngineProgress, "engine" | "major">) => {
      const full = { engine, major: offer.major, stealth: true, ...p };
      onProgress(full);
      report(full);
    };
    const root = rootOf(engine);
    fs.mkdirSync(root, { recursive: true });
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dl-engine-"));
    const staging = path.join(root, `.${offer.version}.part`);
    try {
      fs.rmSync(staging, { recursive: true, force: true });
      const zip = path.join(tmp, "engine.zip");
      await withRetries(
        async () => {
          const sha = await download(offer.url, zip, (percent) => progress({ stage: "download", percent }), 5, "sha256");
          if (sha !== offer.sha256) throw new Error("The download was damaged (its checksum doesn't match). Try again.");
        },
        { onRetry: (err, attempt) => console.warn(`[engines] ${name} ${offer.version}: download attempt ${attempt} failed (${err.message}), trying again`) },
      );
      progress({ stage: "extract", percent: 0 });
      await extract(zip, { dir: staging });
      if (engine === "firefox") await prepareStealthFox(staging);
      else prepareOwnCore(staging);
      const target = path.join(root, offer.version);
      fs.rmSync(target, { recursive: true, force: true });
      fs.renameSync(staging, target);
      if (engine === "chromium") await grantSandboxAccess(path.join(target, path.dirname(cftExecutable())));
      progress({ stage: "extract", percent: 100 });
      removeReplaced(engine);
      return listInstalled(true, engine).find((e) => e.version === offer.version)!;
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
      throw err;
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
    }
  })();
  installing.set(key, job);
  void job.finally(() => installing.delete(key)).catch(() => {
    const offer = stealthCache[engine]?.offer;
    if (offer) report({ engine, major: offer.major, stealth: true, stage: "failed", percent: 0 });
  });
  return job;
};

/**
 * Windows: Chrome's sandboxed helpers (its network service) run in an app container that may only read
 * folders allowing it. Chrome's own installer grants that; an unpacked DiceCore needs it too — without it
 * the network service crashes at the first start, and requests sent to it then (the imported cookies) are lost.
 * Once per engine folder (a marker file remembers it).
 */
export const grantSandboxAccess = async (dir: string) => {
  if (hostOs() !== "windows") return;
  const marker = path.join(dir, ".dicelogin-sandbox");
  if (fs.existsSync(marker)) return;
  await new Promise<void>((resolve) => {
    // ALL APPLICATION PACKAGES and ALL RESTRICTED APPLICATION PACKAGES: read and run, this folder and everything in it
    const p = spawn("icacls", [dir, "/grant", "*S-1-15-2-1:(OI)(CI)(RX)", "*S-1-15-2-2:(OI)(CI)(RX)", "/T", "/C", "/Q"], {
      stdio: "ignore",
      windowsHide: true,
    });
    const timer = setTimeout(() => p.kill(), 60_000);
    p.once("exit", (code) => {
      clearTimeout(timer);
      if (code === 0) fs.writeFileSync(marker, "");
      resolve();
    });
    p.once("error", () => {
      clearTimeout(timer);
      resolve();
    });
  });
};

export const isInstalling = (engine: EngineKind) => [...installing.keys()].some((k) => k.startsWith(`${engine}/`));

let openPrograms: () => string[] = () => [];
/** Set once from main: the browser programs of the open profiles (their engines must not be removed) */
export const setOpenPrograms = (fn: () => string[]) => {
  openPrograms = fn;
};

const IN_USE = "An open profile is using this version. Close the profile and try again.";

export const removeEngine = (version: string, engine: EngineKind = "chromium") => {
  if (!VERSION_RE[engine].test(version)) throw new Error("Invalid version.");
  if (openPrograms().some((exe) => engineVersionOfExe(exe) === version)) throw new Error(IN_USE);
  const dir = path.join(rootOf(engine), version);
  if (!fs.existsSync(dir)) return;
  // moved away first: Windows refuses that while any program runs from the folder, so a browser in use
  // never loses only some of its files
  const gone = path.join(rootOf(engine), `.${version}.old`);
  fs.rmSync(gone, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
  try {
    fs.renameSync(dir, gone);
  } catch (err) {
    throw ["EPERM", "EBUSY", "EACCES"].includes((err as NodeJS.ErrnoException).code ?? "") ? new Error(IN_USE) : err;
  }
  fs.rmSync(gone, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 });
};

/** Builds an update has replaced (a newer one of the same version, or a newer stealth engine); one in use stays until a later check */
export const removeReplaced = (engine: EngineKind) => {
  const newest = new Set<string>();
  for (const e of listInstalled(false, engine)) {
    const kind = e.stealth ? "stealth" : String(e.major);
    if (!newest.has(kind)) {
      newest.add(kind);
      continue;
    }
    try {
      removeEngine(e.version, engine);
    } catch {
      /* an open profile uses it — next time */
    }
  }
};

// ─── IPC ─────────────────────────────────────────────────────

export const guarded =
  <T>(fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!isTrustedSender(event)) return { ok: false as const, error: "Not allowed." };
    try {
      return { ok: true as const, data: await fn(event, ...args) };
    } catch (err) {
      return { ok: false as const, error: (err as Error).message };
    }
  };

const kindOf = (v: unknown): EngineKind => (v === "firefox" ? "firefox" : "chromium");

export function registerEnginesIpc(dir: string) {
  setEnginesDir(dir);
  onEngineProgress((p) => {
    for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send("engines:progress", p);
  });
  const both = async () => {
    const [chromium, firefox, stealth, ownCore] = await Promise.all([
      listAvailable("chromium").catch(() => []),
      listAvailable("firefox").catch(() => []),
      stealthAvailable().catch(() => null),
      stealthAvailable("chromium").catch(() => null),
    ]);
    return {
      // DiceCore at the top level (older screens read it there)
      installed: listInstalled(true, "chromium"),
      available: chromium,
      stealth: ownCore ? { major: ownCore.major, version: ownCore.version } : null,
      firefox: { installed: listInstalled(true, "firefox"), available: firefox, stealth: stealth ? { major: stealth.major, version: stealth.version } : null },
    };
  };
  ipcMain.handle("engines:list", guarded(both));
  ipcMain.handle("engines:install", guarded(async (_e, major, engine) => installEngine(Number(major), () => {}, kindOf(engine))));
  ipcMain.handle("engines:install-stealth", guarded((_e, engine) => installStealth(() => {}, engine === "chromium" ? "chromium" : "firefox")));
  ipcMain.handle("engines:remove", guarded((_e, version, engine) => removeEngine(String(version), kindOf(engine))));
}
