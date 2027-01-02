// Which browser program opens a profile — DiceLogin's own engines, downloaded when needed:
//   a fixed version → exactly that engine (downloaded first if missing)
//   Auto            → the newest engine here (the stable one is downloaded if there is none)
// The Chrome / Firefox installed on the computer is used only when chosen in Settings (or for tests:
// CHROMIUM_PATH / FIREFOX_PATH / DICELOGIN_SYSTEM_BROWSERS=1). Engines are kept up to date in the background.
import { BrowserWindow, ipcMain } from "electron";
import path from "path";
import { engineSettings, findChrome, findFirefox, readSettings } from "./appSettings";
import {
  engineFor,
  forgetAvailable,
  grantSandboxAccess,
  guarded,
  installEngine,
  installStealth,
  isInstalling,
  lastUsed,
  listAvailable,
  listInstalled,
  markUsed,
  onEngineProgress,
  removeEngine,
  removeReplaced,
  stealthAvailable,
  stealthInstalled,
  type AvailableEngine,
  type EngineKind,
  type InstalledEngine,
} from "./engines";
import { chromeVersion, firefoxVersion } from "./platform";
import { browserVersionOf } from "./ownEngine";
import { firefoxScriptDir, installFirefoxScript } from "./firefoxDock";

export type Picked = { exe: string; version: string | null; warning?: string };

const NAME: Record<EngineKind, string> = { chromium: "DiceCore", firefox: "DiceFox" };

/** The computer's own browser, when the user (or a test) asked for it */
const systemBrowser = (engine: EngineKind): Picked | null => {
  const s = readSettings();
  const chosen = engine === "firefox" ? s.firefoxPath || process.env.FIREFOX_PATH : s.chromePath || process.env.CHROMIUM_PATH;
  if (!chosen && !engineSettings().useSystemBrowsers && process.env.DICELOGIN_SYSTEM_BROWSERS !== "1") return null;
  const exe = engine === "firefox" ? findFirefox() : findChrome();
  if (!exe) return null;
  return { exe, version: engine === "firefox" ? firefoxVersion(exe) : chromeVersion(exe) };
};

const fromEngine = async (engine: EngineKind, e: { exe: string; version: string }): Promise<Picked> => {
  markUsed(engine, e.version);
  // engines downloaded by older versions of DiceLogin get the sandbox's access at their next start
  if (engine === "chromium") await grantSandboxAccess(path.dirname(e.exe));
  // DiceFox engines downloaded before the script was added (or changed) get it now
  if (engine === "firefox") installFirefoxScript(firefoxScriptDir(e.exe));
  return { exe: e.exe, version: browserVersionOf(e.version) };
};

const failed = (engine: EngineKind, what: string, err: unknown) =>
  new Error(`Couldn’t download ${what}: ${(err as Error).message}. Check the internet connection and open the profile again.`);

/** The stealth engine is turned on (DiceFox: unless turned off; DiceCore: only when chosen) */
const stealthOn = (engine: EngineKind) => (engine === "firefox" ? engineSettings().stealthFox : engineSettings().stealthCore);

/**
 * Chrome doesn't promise to read the data of a newer Chrome. One version back is fine (160 → 159 tested: cookies,
 * localStorage and IndexedDB stay); further back the sites could be signed out
 */
const tooOldFor = (engineMajor: number, usedMajor: number) => usedMajor > engineMajor + 1;

/** A profile on Auto in the stealth engine: downloaded the first time; meanwhile the standard engine opens */
const pickStealth = async (engine: EngineKind, usedMajor: number | null): Promise<Picked | null> => {
  const have = stealthInstalled(engine);
  const offer = have ?? (engine === "chromium" ? await stealthAvailable(engine).catch(() => null) : null);
  // no build for this computer: the standard engine, without a word
  if (engine === "chromium" && !offer) return null;
  if (engine === "chromium" && offer && usedMajor && tooOldFor(offer.major, usedMajor)) {
    const picked = await pickStandard(engine);
    return { ...picked, warning: picked.warning ?? `This profile was last used in version ${usedMajor}, and the stealth engine is version ${offer.major}. It opened in the standard ${NAME[engine]}, so its data stays safe.` };
  }
  if (have) return fromEngine(engine, have);
  const stock = listInstalled(false, engine).find((e) => !e.stealth);
  // opened once in a much newer standard engine, the profile couldn't go to the stealth one: wait for the download
  if (stock && !(engine === "chromium" && offer && tooOldFor(offer.major, stock.major))) {
    void installStealth(() => {}, engine).catch((err: Error) => console.warn(`[engines] stealth ${NAME[engine]}: ${err.message}`));
    const picked = await fromEngine(engine, stock);
    return { ...picked, warning: `${NAME[engine]}'s stealth engine is downloading (about ${engine === "firefox" ? "1.3 GB" : "200 MB"}). This time the profile opened in the standard ${NAME[engine]}.` };
  }
  try {
    return await fromEngine(engine, await installStealth(() => {}, engine));
  } catch (err) {
    console.warn(`[engines] stealth ${NAME[engine]} couldn't be downloaded: ${(err as Error).message}`);
    return null; // the standard engine below
  }
};

/**
 * The program for a profile — downloads its engine first when it isn't here yet. `stealth`: a profile on Auto
 * may open in the stealth engine (computers only; chosen in Settings). `usedMajor`: the version that last used it
 */
export const pickBrowser = async (engine: EngineKind, mode: "auto" | "manual", major: number | null, stealth = false, usedMajor: number | null = null): Promise<Picked> => {
  const system = systemBrowser(engine);
  if (mode === "manual" && major) {
    const have = engineFor(major, engine);
    if (have) return fromEngine(engine, have);
    if (system?.version && Number(system.version.split(".")[0]) === major) return system;
    try {
      return fromEngine(engine, await installEngine(major, () => {}, engine));
    } catch (err) {
      if ((err as Error).message.includes("isn’t available to download")) throw err;
      throw failed(engine, `${NAME[engine]} ${major}`, err);
    }
  }
  if (system) return system;
  if (stealth && stealthOn(engine)) {
    const picked = await pickStealth(engine, usedMajor);
    if (picked) return picked;
  }
  return pickStandard(engine);
};

/** The newest standard engine; the stable one is downloaded if there is none */
const pickStandard = async (engine: EngineKind): Promise<Picked> => {
  const newest = listInstalled(false, engine).find((e) => !e.stealth);
  if (newest) return fromEngine(engine, newest);
  try {
    const stable = (await listAvailable(engine)).find((a) => a.stable);
    if (!stable) throw new Error("no version was offered");
    return fromEngine(engine, await installEngine(stable.major, () => {}, engine));
  } catch (err) {
    // no internet the very first time: the computer's own browser is better than nothing
    console.warn(`[engines] ${NAME[engine]} couldn't be downloaded: ${(err as Error).message}`);
    const exe = engine === "firefox" ? findFirefox() : findChrome();
    if (exe) {
      return {
        exe,
        version: engine === "firefox" ? firefoxVersion(exe) : chromeVersion(exe),
        warning: `${NAME[engine]} couldn’t be downloaded, so the ${engine === "firefox" ? "Firefox" : "Chrome"} installed on this computer opened it.`,
      };
    }
    throw failed(engine, NAME[engine], err);
  }
};

// ─── Keeping engines up to date (in the background) ──────────

const DAY = 86_400_000;
const UNUSED_DAYS = 30;

/** Engines to remove: not used for 30 days, and not the newest one of their kind */
export const staleEngines = (installed: { version: string; major: number }[], used: (version: string) => number, now = Date.now()) =>
  installed.slice(1).filter((e) => now - used(e.version) > UNUSED_DAYS * DAY);

export type EngineUpdate = { engine: EngineKind; major: number; version: string; stealth: boolean };

/** New versions (not fixes of a version that's here) of engines this computer already has */
export const newVersions = (
  engine: EngineKind,
  installed: Pick<InstalledEngine, "major" | "stealth">[],
  available: AvailableEngine[],
  stealth: { major: number; version: string } | null,
): EngineUpdate[] => {
  const newer = (here: { major: number }[], offer?: { major: number } | null) => !!offer && here.length > 0 && here.every((e) => e.major < offer.major);
  const stable = available.find((a) => a.stable);
  const out: EngineUpdate[] = [];
  if (stable && newer(installed.filter((e) => !e.stealth), stable)) out.push({ engine, major: stable.major, version: stable.version, stealth: false });
  if (stealth && newer(installed.filter((e) => e.stealth), stealth)) out.push({ engine, major: stealth.major, version: stealth.version, stealth: true });
  return out;
};

/** The computer's own browser is used instead of this engine */
const replacedBySystem = (engine: EngineKind) => engineSettings().useSystemBrowsers && !!(engine === "firefox" ? findFirefox() : findChrome());

/** Updates one kind of engine; returns how many downloads failed. A new version waits for the user when set to "ask" */
const refresh = async (engine: EngineKind, ensureStable: boolean) => {
  let failures = 0;
  const missed = (what: string) => (err: Error) => {
    failures++;
    console.warn(`[engines] ${what}: ${err.message}`);
  };
  const available = await listAvailable(engine);
  const installed = listInstalled(false, engine).filter((e) => !e.stealth);
  const stable = available.find((a) => a.stable);
  const ask = engineSettings().engineUpdates === "ask";
  // the stable version, and a newer build (security fix) of every version that's here
  const wanted = new Set<number>();
  if (stable && (installed.length ? !ask && installed.every((e) => e.major < stable.major) : ensureStable)) wanted.add(stable.major);
  for (const e of installed) {
    const offer = available.find((a) => a.major === e.major);
    if (offer && offer.version !== e.version) wanted.add(e.major);
  }
  for (const major of wanted) {
    const have = engineFor(major, engine);
    const offer = available.find((a) => a.major === major);
    if (have && offer && have.version === offer.version) continue;
    await installEngine(major, () => {}, engine).catch(missed(`${engine} ${major}`));
  }
  removeReplaced(engine);
  const stealth = stealthInstalled(engine);
  const stale = staleEngines(listInstalled(false, engine).filter((e) => !e.stealth), (v) => lastUsed(engine, v));
  // the stealth engine is kept up to date while it's on; turned off, it goes after 30 days unused
  if (stealth && stealthOn(engine)) {
    const offer = await stealthAvailable(engine);
    if (offer && (!ask || offer.major === stealth.major)) await installStealth(() => {}, engine).catch(missed(`stealth ${NAME[engine]}`));
  }
  else if (stealth && Date.now() - lastUsed(engine, stealth.version) > UNUSED_DAYS * DAY) stale.push(stealth);
  for (const old of stale) {
    try {
      removeEngine(old.version, engine);
    } catch {
      /* in use — next time */
    }
  }
  return failures;
};

export type EngineCheck = { checking: boolean; checkedAt: number | null; failed: boolean; updates: EngineUpdate[] };
let lastCheck: Omit<EngineCheck, "updates"> = { checking: false, checkedAt: null, failed: false };
let checkRunning: Promise<EngineCheck> | null = null;

/** what the download servers offered at the last check */
type StealthVersion = { major: number; version: string } | null;
const offered: { chromium: AvailableEngine[]; firefox: AvailableEngine[]; stealth: Record<EngineKind, StealthVersion> } = { chromium: [], firefox: [], stealth: { chromium: null, firefox: null } };

/** The last check, and the new versions still waiting for the user (compared with what is installed now) */
export const engineCheck = (): EngineCheck => ({
  ...lastCheck,
  updates: (["chromium", "firefox"] as const).flatMap((engine) =>
    replacedBySystem(engine)
      ? []
      : newVersions(engine, listInstalled(false, engine), offered[engine], stealthOn(engine) ? offered.stealth[engine] : null),
  ),
});
const publish = () => {
  for (const w of BrowserWindow.getAllWindows()) if (!w.isDestroyed()) w.webContents.send("engines:check", engineCheck());
};

/** Look for newer engines and download what the setting allows; the rest is offered */
export const checkEngines = (): Promise<EngineCheck> => {
  checkRunning ??= (async () => {
    lastCheck = { ...lastCheck, checking: true };
    publish();
    let failures = 0;
    forgetAvailable();
    for (const engine of ["chromium", "firefox"] as const) {
      try {
        offered[engine] = await listAvailable(engine);
        if (stealthInstalled(engine)) offered.stealth[engine] = await stealthAvailable(engine);
        if (engineSettings().engineUpdates === "off" || isInstalling(engine) || replacedBySystem(engine)) continue;
        failures += await refresh(engine, engine === "chromium");
      } catch (err) {
        failures++;
        console.warn(`[engines] ${engine}: ${(err as Error).message}`);
      }
    }
    lastCheck = { checking: false, checkedAt: Date.now(), failed: failures > 0 };
    publish();
    return engineCheck();
  })().finally(() => {
    checkRunning = null;
  });
  return checkRunning;
};

/** The user said yes: download the new versions that were offered. Returns false when one of them failed */
export const updateEngines = async () => {
  let ok = true;
  for (const u of engineCheck().updates) {
    try {
      await (u.stealth ? installStealth(() => {}, u.engine) : installEngine(u.major, () => {}, u.engine));
    } catch (err) {
      ok = false;
      console.warn(`[engines] ${u.engine} ${u.version}: ${(err as Error).message}`);
    }
  }
  publish();
  return ok;
};

let timer: NodeJS.Timeout | null = null;

/** Soon after start and every 12 hours: DiceCore always, DiceFox once it has been used here */
export const startEngineUpkeep = () => {
  const tick = async () => {
    if (engineSettings().engineUpdates !== "off") await checkEngines();
  };
  ipcMain.handle("engines:check", guarded(() => checkEngines()));
  ipcMain.handle("engines:check-status", guarded(() => engineCheck()));
  ipcMain.handle("engines:update", guarded(() => updateEngines()));
  // one downloaded in Settings or for a profile isn't offered any more
  onEngineProgress((p) => {
    if (p.stage === "extract" && p.percent >= 100) publish();
  });
  setTimeout(() => void tick(), 15_000);
  timer = setInterval(() => void tick(), 12 * 60 * 60 * 1000);
  return () => {
    if (timer) clearInterval(timer);
  };
};
