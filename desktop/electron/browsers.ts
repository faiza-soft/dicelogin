// Which browser program opens a profile — DiceLogin's own engines, downloaded when needed:
//   a fixed version → exactly that engine (downloaded first if missing)
//   Auto            → the newest engine here (the stable one is downloaded if there is none)
// The Chrome / Firefox installed on the computer is used only when chosen in Settings (or for tests:
// CHROMIUM_PATH / FIREFOX_PATH / DICELOGIN_SYSTEM_BROWSERS=1). Engines are kept up to date in the background.
import path from "path";
import { engineSettings, findChrome, findFirefox, readSettings } from "./appSettings";
import {
  engineFor,
  grantSandboxAccess,
  installEngine,
  installStealth,
  isInstalling,
  lastUsed,
  listAvailable,
  listInstalled,
  markUsed,
  removeEngine,
  stealthInstalled,
  type EngineKind,
} from "./engines";
import { chromeVersion, firefoxVersion } from "./platform";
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
  return { exe: e.exe, version: e.version };
};

const failed = (engine: EngineKind, what: string, err: unknown) =>
  new Error(`Couldn’t download ${what}: ${(err as Error).message}. Check the internet connection and open the profile again.`);

/** DiceFox on Auto in the stealth engine: downloaded the first time (about 1.3 GB); meanwhile stock Firefox opens */
const pickStealth = async (): Promise<Picked | null> => {
  const have = stealthInstalled();
  if (have) return fromEngine("firefox", have);
  const stock = listInstalled(false, "firefox").find((e) => !e.stealth);
  if (stock) {
    void installStealth().catch((err: Error) => console.warn(`[engines] stealth DiceFox: ${err.message}`));
    const picked = await fromEngine("firefox", stock);
    return { ...picked, warning: "DiceFox's stealth engine is downloading (about 1.3 GB). This time the profile opened in the standard DiceFox." };
  }
  try {
    return await fromEngine("firefox", await installStealth());
  } catch (err) {
    console.warn(`[engines] stealth DiceFox couldn't be downloaded: ${(err as Error).message}`);
    return null; // stock Firefox below
  }
};

/**
 * The program for a profile — downloads its engine first when it isn't here yet. `stealth`: a DiceFox profile on
 * Auto may open in the stealth engine (computers only; and it can be turned off in Settings)
 */
export const pickBrowser = async (engine: EngineKind, mode: "auto" | "manual", major: number | null, stealth = false): Promise<Picked> => {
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
  if (engine === "firefox" && stealth && engineSettings().stealthFox) {
    const picked = await pickStealth();
    if (picked) return picked;
  }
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

const refresh = async (engine: EngineKind, ensureStable: boolean) => {
  const available = await listAvailable(engine);
  const installed = listInstalled(false, engine).filter((e) => !e.stealth);
  const stable = available.find((a) => a.stable);
  // the stable version, and a newer build (security fix) of every version that's here
  const wanted = new Set<number>();
  if (stable && (ensureStable || installed.length)) wanted.add(stable.major);
  for (const e of installed) {
    const offer = available.find((a) => a.major === e.major);
    if (offer && offer.version !== e.version) wanted.add(e.major);
  }
  for (const major of wanted) {
    const have = engineFor(major, engine);
    const offer = available.find((a) => a.major === major);
    if (have && offer && have.version === offer.version) continue;
    await installEngine(major, () => {}, engine).catch((err: Error) => console.warn(`[engines] ${engine} ${major}: ${err.message}`));
  }
  const stealth = engine === "firefox" ? stealthInstalled() : null;
  const stale = staleEngines(listInstalled(false, engine).filter((e) => !e.stealth), (v) => lastUsed(engine, v));
  // the stealth engine is kept up to date while it's on; turned off, it goes after 30 days unused
  if (stealth && engineSettings().stealthFox) await installStealth().catch((err: Error) => console.warn(`[engines] stealth DiceFox: ${err.message}`));
  else if (stealth && Date.now() - lastUsed(engine, stealth.version) > UNUSED_DAYS * DAY) stale.push(stealth);
  for (const old of stale) {
    try {
      removeEngine(old.version, engine);
    } catch {
      /* in use — next time */
    }
  }
};

let timer: NodeJS.Timeout | null = null;

/** Soon after start and every 12 hours: DiceCore always, DiceFox once it has been used here */
export const startEngineUpkeep = () => {
  const tick = async () => {
    if (!engineSettings().autoUpdateEngines) return;
    for (const engine of ["chromium", "firefox"] as const) {
      if (isInstalling(engine)) continue;
      if (engineSettings().useSystemBrowsers && (engine === "firefox" ? findFirefox() : findChrome())) continue;
      await refresh(engine, engine === "chromium").catch((err: Error) => console.warn(`[engines] ${engine}: ${err.message}`));
    }
  };
  setTimeout(() => void tick(), 15_000);
  timer = setInterval(() => void tick(), 12 * 60 * 60 * 1000);
  return () => {
    if (timer) clearInterval(timer);
  };
};
