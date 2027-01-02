// DiceLogin's own Chromium (github.com/mahbubul-faizaexpress/dicecore-chromium) changes values inside the browser,
// where a page can't notice it. A build says what it can do in dicelogin-engine.json next to its program:
//   {"switches":["seed","standard-fonts","cores","memory","hide-local-voices","webgl-image","gpu","hide-webgpu","os-fonts","platform"]}
// What the engine does is taken out of the page script (protection.ts); with nothing left there is no script at all.
// Any other Chrome has no such file and works as before.
import fs from "fs";
import path from "path";
import { platformFor, type Hardware } from "./fingerprint";
import { hostOs } from "./platform";
import { gpuFor, type ProtectionSettings } from "./protection";
import type { StealthOffer } from "./stealthFox";

// ─── Its builds ──────────────────────────────────────────────

export const OWN_REPO = "mahbubul-faizaexpress/dicecore-chromium";

/** "159.0.8154.112-dice.1": a build of our own Chromium (Chrome for Testing engines are "159.0.8154.112") */
export const isOwnVersion = (v: string) => /^\d+\.\d+\.\d+\.\d+-dice\.\d+$/.test(v);
/** The version the browser itself reports */
export const browserVersionOf = (v: string) => v.replace(/-dice\.\d+$/, "");

type GhRelease = { tag_name: string; prerelease: boolean; draft: boolean; assets: { name: string; browser_download_url: string; digest?: string | null }[] };

/** The newest released build for this computer, with its SHA-256 from GitHub (only Windows x64 is built so far) */
export const pickOwnRelease = (releases: GhRelease[], os = hostOs(), arch: string = process.arch): StealthOffer | null => {
  if (os !== "windows" || arch !== "x64") return null;
  const offers: StealthOffer[] = [];
  for (const r of releases) {
    const version = r.tag_name.replace(/^v/, "");
    if (r.prerelease || r.draft || !isOwnVersion(version)) continue;
    const asset = r.assets.find((a) => a.name === `dicecore-${version}-win.x86_64.zip`);
    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? "")?.[1];
    if (!asset || !sha256 || !asset.browser_download_url.startsWith(`https://github.com/${OWN_REPO}/`)) continue;
    offers.push({ major: Number(version.split(".")[0]), version, url: asset.browser_download_url, sha256 });
  }
  return offers.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }))[0] ?? null;
};

// ─── What a build can do ─────────────────────────────────────

const KNOWN = ["seed", "standard-fonts", "cores", "memory", "hide-local-voices", "webgl-image", "gpu", "hide-webgpu", "os-fonts", "platform"] as const;
export type EngineSwitch = (typeof KNOWN)[number];

export const engineSwitches = (chromeExe: string): Set<EngineSwitch> => {
  try {
    const info = JSON.parse(fs.readFileSync(path.join(path.dirname(chromeExe), "dicelogin-engine.json"), "utf8")) as { switches?: unknown };
    return new Set(KNOWN.filter((k) => Array.isArray(info.switches) && info.switches.includes(k)));
  } catch {
    return new Set();
  }
};

/** The engine's arguments for this profile, and what is left for the page script and the workers' script */
export const planEngine = (can: Set<EngineSwitch>, p: ProtectionSettings | null, hw: Pick<Hardware, "cores" | "standardFonts">, os: string, host: string) => {
  const args: string[] = [];
  const left = p ? { ...p } : null;
  let workerCores = hw.cores;
  // set up as another system: workers would name this computer's
  const platform = platformFor(os).nav;
  let workerPlatform = platform === platformFor(host).nav ? undefined : platform;
  if (workerPlatform && can.has("platform")) {
    args.push(`--dice-platform=${workerPlatform}`);
    workerPlatform = undefined;
  }

  // one seed is for canvas and sound together: with only one of them chosen the script does it
  const seeded = !!(left?.canvas && left.audio && can.has("seed"));
  if (left && seeded) {
    args.push(`--dice-seed=${left.seed}`);
    left.canvas = false;
    left.audio = false;
    // a page knows the size of a box it made: a changed one would give the profile away
    left.clientRects = false;
    // the WebGL picture comes from the same seed
    if (left.webglImage && can.has("webgl-image")) {
      args.push("--dice-webgl");
      left.webglImage = false;
    }
  }
  if (left?.webgl === "masked" && can.has("gpu")) {
    const gpu = gpuFor(os, left.seed);
    args.push(`--dice-gpu-vendor=${gpu.vendor}`, `--dice-gpu-renderer=${gpu.renderer}`);
    left.webgl = "real";
    // WebGPU would name the real card ("auto" hid it with a masked one)
    if (left.webgpu === "auto") left.webgpu = "hide";
  }
  if (left?.webgpu === "hide" && can.has("hide-webgpu")) {
    args.push("--dice-hide-webgpu");
    left.webgpu = "real";
  }
  // a Mac or Linux profile on Windows: that system's fonts, and none of Windows' own
  const fontsOs = host === "windows" && (os === "mac" || os === "linux") && can.has("os-fonts") ? os : null;
  if (fontsOs) args.push(`--dice-fonts-os=${fontsOs}`);
  // fonts the user or Office added are the same in all profiles of a computer
  if ((left || hw.standardFonts) && can.has("standard-fonts") && host === "windows" && os === "windows") args.push("--dice-standard-fonts");
  if (hw.cores && can.has("cores")) {
    args.push(`--dice-cores=${hw.cores}`);
    workerCores = undefined;
  }
  // 0.5 and 1 GB aren't values Chrome reports on a computer any more: the engine doesn't take them
  if (left?.deviceMemory && left.deviceMemory >= 2 && can.has("memory")) {
    args.push(`--dice-memory=${left.deviceMemory}`);
    left.deviceMemory = null;
  }
  if (left?.voices === "os") {
    if (os === host) {
      // nothing to hide; only worth leaving out where that ends the script
      if (can.size) left.voices = "real";
    } else if (can.has("hide-local-voices")) {
      args.push("--dice-hide-local-voices");
      left.voices = "real";
    }
  }
  return { args, protection: left, workerCores, workerPlatform, fontsOs };
};

/** Chrome's monospace font, in the profile's Preferences file. Windows' Consolas is hidden from a Mac or Linux
 * profile, so it gets that system's own (drawn with a Windows font of the same kind); otherwise Chrome's default */
const FIXED_FONT: Record<string, string> = { mac: "Courier", linux: "DejaVu Sans Mono" };

export const writeChromeFixedFont = (profileDir: string, fontsOs: string | null) => {
  const file = path.join(profileDir, "Default", "Preferences");
  let prefs: Record<string, unknown>;
  try {
    prefs = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    if (!fontsOs) return; // first open: Chrome's default is right
    prefs = {};
  }
  const obj = (o: Record<string, unknown>, k: string) => {
    if (!o[k] || typeof o[k] !== "object") o[k] = {};
    return o[k] as Record<string, unknown>;
  };
  const fixed = obj(obj(obj(obj(prefs, "webkit"), "webprefs"), "fonts"), "fixed");
  const want = fontsOs ? FIXED_FONT[fontsOs] : undefined;
  if (want) {
    if (fixed.Zyyy === want) return;
    fixed.Zyyy = want;
  } else {
    // only take back what DiceLogin set
    if (!Object.values(FIXED_FONT).includes(fixed.Zyyy as string)) return;
    delete fixed.Zyyy;
  }
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(prefs), "utf8");
};

/** The Chrome version that last used a profile folder (null: a new profile) */
export const lastChromeMajor = (profileDir: string): number | null => {
  let major = 0;
  try {
    major = parseInt(fs.readFileSync(path.join(profileDir, "Last Version"), "utf8"), 10) || 0;
  } catch {
    /* never opened here */
  }
  // data brought from another computer comes without that file; only Chrome 160 and newer make this one
  if (fs.statSync(path.join(profileDir, "Default", "LocalStorage"), { throwIfNoEntry: false })?.isFile()) major = Math.max(major, 160);
  return major || null;
};
