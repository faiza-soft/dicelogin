// A profile's device identity, kept consistent: user-agent string, navigator.platform, Client Hints,
// screen, CPU cores, touch, Do Not Track, camera / microphone, fonts.
// DiceCore (Chrome): set over the DevTools pipe on every tab (native — not page scripts).
// DiceFox (Firefox): prefs in user.js where Firefox has them.
import fs from "fs";
import { chromeVersion, firefoxVersion } from "./platform";
import path from "path";

export type Os = "windows" | "mac" | "linux" | "android" | "ios";

export type HardwareSettings = {
  /** "real" (default; old profiles say "Predefined") | "custom" */
  screenResolution?: string;
  /** "1920x1080" or "1920x1080@1.25" (device pixel ratio) */
  customResolutionValue?: string;
  /** "real" (default; old profiles say "Custom") | "custom" */
  cpuMode?: string;
  /** "8" (old profiles: "12 cores") */
  cpuCore?: string;
  /** "default" | "on" | "off" */
  doNotTrack?: string;
  /** true = sites may ask for camera / microphone; false = always blocked */
  mediaDeviceEnabled?: boolean;
  /** "real" | "standard" (DiceFox only: only the fonts every Windows / Mac / Linux has) */
  fonts?: string;
  /** Android / iOS: false = an ordinary window (sites still see the phone's user-agent and touch) */
  mobileView?: boolean;
  /** "Enable" (default) | "Disable": websites may not reach this computer or its local network */
  portScanProtection?: string;
};

export type Hardware = {
  /** Android / iOS opened as a phone (unless its mobile view is off): always has a screen */
  phone?: boolean;
  screen?: { width: number; height: number; dpr: number };
  cores?: number;
  touch: boolean;
  dnt: boolean | null;
  blockMedia: boolean;
  standardFonts: boolean;
  /** a website may not reach localhost or the local network (port scans) — denied without asking */
  blockLocalNetwork: boolean;
};

const RES_RE = /^(\d{3,5})x(\d{3,5})(?:@(\d(?:\.\d{1,2})?))?$/;

export const parseResolution = (v: string | undefined) => {
  const m = RES_RE.exec((v ?? "").trim());
  if (!m) return null;
  const width = Number(m[1]);
  const height = Number(m[2]);
  const dpr = m[3] ? Number(m[3]) : 1;
  if (width < 320 || height < 320 || width > 8192 || height > 8192 || dpr < 0.5 || dpr > 4) return null;
  return { width, height, dpr };
};

/** Pixel 8 and iPhone 15 — the phones the user-agent and Client Hints stand for */
const PHONE_SCREENS: Record<string, { width: number; height: number; dpr: number }> = {
  android: { width: 412, height: 915, dpr: 2.625 },
  ios: { width: 393, height: 852, dpr: 3 },
};

export const resolveHardware = (fp: HardwareSettings | null | undefined, os: string): Hardware => {
  const hw: Hardware = {
    touch: os === "android" || os === "ios",
    dnt: fp?.doNotTrack === "on" ? true : fp?.doNotTrack === "off" ? false : null,
    blockMedia: fp?.mediaDeviceEnabled === false,
    standardFonts: fp?.fonts === "standard",
    blockLocalNetwork: fp?.portScanProtection !== "Disable",
  };
  if (fp?.screenResolution === "custom") {
    const r = parseResolution(fp.customResolutionValue);
    if (r) hw.screen = r;
  }
  const phone = PHONE_SCREENS[os];
  if (phone && fp?.mobileView !== false) {
    hw.phone = true;
    // "Real" would be this computer's screen, and so may a size saved before the system was changed;
    // no phone has a pixel ratio of 1 (what's saved when none is chosen)
    if (!hw.screen || hw.screen.width > hw.screen.height || hw.screen.width > 1024) hw.screen = phone;
    else if (hw.screen.dpr === 1) hw.screen = { ...hw.screen, dpr: phone.dpr };
  }
  if (fp?.cpuMode === "custom") {
    const n = parseInt(String(fp.cpuCore ?? ""), 10);
    if ([1, 2, 4, 6, 8, 10, 12, 16, 20, 24, 32].includes(n)) hw.cores = n;
  }
  return hw;
};

// ─── Platform per OS ─────────────────────────────────────────

type PlatformInfo = {
  /** navigator.platform */
  nav: string;
  /** Client Hints */
  ch: string;
  chVersion: string;
  mobile: boolean;
  model: string;
  architecture: string;
  bitness: string;
  /** Firefox navigator.oscpu */
  oscpu: string;
};

/** osVersion as stored on the profile ("11", "10", "15", "ubuntu-24.04" …) */
export const platformFor = (os: string, osVersion = ""): PlatformInfo => {
  switch (os) {
    case "mac":
      return { nav: "MacIntel", ch: "macOS", chVersion: `${parseInt(osVersion, 10) || 15}.0.0`, mobile: false, model: "", architecture: "arm", bitness: "64", oscpu: "Intel Mac OS X 10.15" };
    case "linux":
      return { nav: "Linux x86_64", ch: "Linux", chVersion: "6.8.0", mobile: false, model: "", architecture: "x86", bitness: "64", oscpu: "Linux x86_64" };
    case "android":
      return { nav: "Linux armv81", ch: "Android", chVersion: "14.0.0", mobile: true, model: "Pixel 8", architecture: "", bitness: "", oscpu: "Linux armv81" };
    case "ios":
      return { nav: "iPhone", ch: "iOS", chVersion: "17.4.0", mobile: true, model: "", architecture: "", bitness: "", oscpu: "iPhone OS 17_4 like Mac OS X" };
    default:
      // UA-CH platformVersion: Windows 11 24H2 = 19.0.0 (13+ is Windows 11); Windows 10 = 10.0.0 or lower
      return { nav: "Win32", ch: "Windows", chVersion: osVersion === "10" ? "10.0.0" : "19.0.0", mobile: false, model: "", architecture: "x86", bitness: "64", oscpu: "Windows NT 10.0; Win64; x64" };
  }
};

// ─── Real engine version (so the user-agent never claims another Chrome / Firefox) ───

/** Chrome keeps its files in a folder named after its version next to chrome.exe */
export const chromeVersionOf = (chromeExe: string) => chromeVersion(chromeExe);

/** Firefox: application.ini → Version=146.0.1 */
export const firefoxVersionOf = (firefoxExe: string) => firefoxVersion(firefoxExe);

/** "…Chrome/131.0.0.0…" → the installed major, reduced like real Chrome ("146.0.0.0") */
export const alignChromeUa = (ua: string, fullVersion: string | null) => {
  if (!fullVersion) return ua;
  const major = fullVersion.split(".")[0];
  return ua.replace(/(Chrome|CriOS)\/\d+(\.\d+){0,3}/, `$1/${major}.0.0.0`);
};

export const alignFirefoxUa = (ua: string, version: string | null) => {
  if (!version) return ua;
  const major = version.split(".")[0];
  return ua.replace(/rv:\d+(\.\d+)?/, `rv:${major}.0`).replace(/(Firefox|FxiOS)\/\d+(\.\d+)?/, `$1/${major}.0`).replace(/Gecko\/\d+\.0/, `Gecko/${major}.0`);
};

// ─── DiceCore: Client Hints ──────────────────────────────────

export type Brand = { brand: string; version: string };

// Chrome's own brand list follows from its major version (components/embedder_support/user_agent_utils.cc)
const brandOrder = (major: number) => [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]][major % 6];
const inOrder = (major: number, grease: Brand, chromium: Brand, chrome: Brand) => {
  const order = brandOrder(major);
  const out: Brand[] = [];
  [grease, chromium, chrome].forEach((b, i) => (out[order[i]] = b));
  return out;
};

/** The brands Chrome of this version sends, with its made-up "GREASE" one. `full`: the versions in full */
export const chromeBrands = (fullVersion: string, full = false): Brand[] => {
  const major = Number(fullVersion.split(".")[0]);
  const chars = [" ", "(", ":", "-", ".", "/", ")", ";", "=", "?", "_"];
  const grease = { brand: `Not${chars[major % 11]}A${chars[(major + 1) % 11]}Brand`, version: ["8", "99", "24"][major % 3] + (full ? ".0.0.0" : "") };
  const version = full ? fullVersion : String(major);
  return inOrder(major, grease, { brand: "Chromium", version }, { brand: "Google Chrome", version });
};

/** A plain Chromium doesn't name "Google Chrome", but the user-agent says Chrome: added where Chrome itself puts it */
export const withChromeBrand = (list: Brand[], version: string): Brand[] => {
  const chromium = list.find((b) => b.brand === "Chromium");
  const grease = list.find((b) => b.brand !== "Chromium");
  if (list.length !== 2 || !chromium || !grease) return list;
  return inOrder(Number(version.split(".")[0]), grease, chromium, { brand: "Google Chrome", version });
};

/** Real brands from the running browser (keeps Chrome's own GREASE value), or the list Chrome of this version has */
export const userAgentMetadata = (
  os: string,
  osVersion: string,
  fullVersion: string,
  real?: { brands?: Brand[]; fullVersionList?: Brand[] },
) => {
  const p = platformFor(os, osVersion);
  const major = fullVersion.split(".")[0];
  const brands = real?.brands?.length ? withChromeBrand(real.brands, major) : chromeBrands(fullVersion);
  const fullVersionList = real?.fullVersionList?.length ? withChromeBrand(real.fullVersionList, fullVersion) : chromeBrands(fullVersion, true);
  return {
    brands,
    fullVersionList,
    fullVersion,
    platform: p.ch,
    platformVersion: p.chVersion,
    architecture: p.architecture,
    model: p.model,
    mobile: p.mobile,
    bitness: p.bitness,
    wow64: false,
  };
};

// ─── DiceFox prefs ───────────────────────────────────────────

export const firefoxIdentityPrefs = (os: string, osVersion: string, hw: Hardware): [string, string | number | boolean][] => {
  const p = platformFor(os, osVersion);
  const prefs: [string, string | number | boolean][] = [
    ["general.platform.override", p.nav],
    ["general.oscpu.override", p.oscpu],
  ];
  if (hw.phone) {
    prefs.push(
      // the page's own phone layout (<meta name="viewport">), touch, and a finger instead of a mouse
      ["dom.meta-viewport.enabled", true],
      ["dom.w3c_touch_events.enabled", 1],
      ["dom.w3c_touch_events.legacy_apis.enabled", true], // ontouchstart, which sites look for
      ["dom.maxtouchpoints.testing.value", 5],
      ["ui.primaryPointerCapabilities", 1],
      ["ui.allPointerCapabilities", 1],
      ["ui.useOverlayScrollbars", 1],
    );
  }
  if (hw.cores) prefs.push(["dom.maxHardwareConcurrency", hw.cores]);
  if (hw.dnt !== null) prefs.push(["privacy.donottrackheader.enabled", hw.dnt]);
  if (hw.blockMedia) prefs.push(["permissions.default.camera", 2], ["permissions.default.microphone", 2]);
  if (hw.blockLocalNetwork) prefs.push(["permissions.default.loopback-network", 2], ["permissions.default.local-network", 2]);
  if (hw.standardFonts) {
    // 1 = only the fonts that ship with the operating system
    for (const k of ["standard", "trackingprotection", "private"]) prefs.push([`layout.css.font-visibility.${k}`, 1]);
  }
  return prefs;
};

/** Chrome reads Do Not Track from the profile's Preferences file */
export const writeChromeDnt = (profileDir: string, dnt: boolean | null) => {
  if (dnt === null) return;
  const file = path.join(profileDir, "Default", "Preferences");
  let prefs: Record<string, unknown> = {};
  try {
    prefs = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    /* first open */
  }
  prefs.enable_do_not_track = dnt;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(prefs), "utf8");
};
