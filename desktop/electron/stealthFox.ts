// DiceFox's stealth engine: Camoucat (MPL-2.0, https://github.com/daijro/camoucat), a Firefox whose fingerprint is
// set inside the browser itself: time zone, screen, CPU, WebGL, fonts, voices and media devices, in pages, frames
// and workers alike, with nothing for a page's scripts to find. Stock Firefox can only hide some of these.
//
// The identity comes from Camoucat's own launcher library (camoucore, MIT): devices recorded from real computers,
// so the graphics card, its WebGL limits, the fonts and the screen belong together. It's drawn once per profile and
// kept in the profile's folder (cloud backups take it along); what follows the proxy (time zone, place, language)
// is set again at every start. The browser reads it from CAMOU_CONFIG_1..N in its environment, never from its
// command line.
import fs from "fs";
import { createRequire } from "module";
import path from "path";
import { hostOs } from "./platform";

export const STEALTH_REPO = "daijro/camoucat";
const IDENTITY_FILE = "dicelogin-identity.json";

/** "159.0-beta.48": a stealth engine's version (stock Firefox engines are "161.0" or "161.0.1") */
export const isStealthVersion = (v: string) => /^\d+\.\d+-beta\.\d+$/.test(v);

/** The stealth engine's program, by its name */
export const isStealthExe = (exe: string) => /^camoucat(\.exe)?$/i.test(path.basename(exe));

/** The program inside an installed stealth engine folder */
export const stealthExecutable = () =>
  hostOs() === "windows" ? "camoucat.exe" : hostOs() === "mac" ? path.join("Camoucat.app", "Contents", "MacOS", "camoucat") : "camoucat";

/** The stealth engine is for computers only (phones keep stock Firefox) */
export const stealthOsOf = (os: string) => ({ windows: "windows", mac: "macos", linux: "linux" })[os] as "windows" | "macos" | "linux" | undefined;

type GhRelease = { tag_name: string; prerelease: boolean; draft: boolean; assets: { name: string; browser_download_url: string; digest?: string | null }[] };
export type StealthOffer = { major: number; version: string; url: string; sha256: string };

const ASSET_OS = { windows: "win", mac: "mac", linux: "lin" } as const;

/** The newest stable (not pre-release) build for this computer, with its SHA-256 from GitHub */
export const pickStealthRelease = (releases: GhRelease[], os = hostOs(), arch = process.arch): StealthOffer | null => {
  const target = `${ASSET_OS[os]}.${arch === "arm64" ? "arm64" : "x86_64"}`;
  for (const r of releases) {
    if (r.prerelease || r.draft) continue;
    const m = /^v(\d+\.\d+-beta\.\d+)$/.exec(r.tag_name);
    if (!m) continue;
    const version = m[1];
    const asset = r.assets.find((a) => a.name === `camoucat-${version}-${target}.zip`);
    const sha256 = /^sha256:([0-9a-f]{64})$/.exec(asset?.digest ?? "")?.[1];
    if (!asset || !sha256 || !asset.browser_download_url.startsWith("https://github.com/")) continue;
    return { major: Number(version.split(".")[0]), version, url: asset.browser_download_url, sha256 };
  }
  return null;
};

// ─── The identity ────────────────────────────────────────────

type Prefs = Record<string, string | number | boolean>;
/** `env`: Linux only, the fonts the identity's system has (FONTCONFIG_FILE) */
export type StealthIdentity = { v: 1; key: string; config: Record<string, unknown>; prefs: Prefs; env?: Record<string, string> };

/** What the identity is drawn for: a change here draws a new one */
export type IdentityInput = {
  os: "windows" | "macos" | "linux";
  major: number;
  cores?: number;
  screen?: { width: number; height: number };
  /** this monitor's work area: a window drawn larger than it is made smaller (not part of the device) */
  display?: { width: number; height: number };
};

const keyOf = (i: IdentityInput) => JSON.stringify([i.os, i.major, i.cores ?? null, i.screen ? `${i.screen.width}x${i.screen.height}` : null]);

/** Values that change with the proxy or the computer, set at every start */
export type LiveValues = {
  timezone?: string;
  geolocation?: { latitude: number; longitude: number; accuracy: number };
  language?: string;
  /** the proxy's exit IP: what WebRTC shows */
  publicIp?: string;
  /** this screen's real scale: pages are drawn at it, so the identity says the same */
  dpr: number;
};

// prefs from the identity DiceLogin doesn't take: pages are drawn at the screen's own scale (the identity's
// scale would make the window twice as big on an ordinary screen), and the menus' language stays as installed
const SKIPPED_PREFS = new Set(["layout.css.devPixelsPerPx", "intl.locale.requested"]);

type Camoucore = { launchOptions: (o: Record<string, unknown>) => Promise<{ env: Record<string, string>; firefoxUserPrefs?: Prefs }> };
const LIBRARY = "camoucore/camoucat/utils.js";

const camoucore = async (): Promise<Camoucore> => {
  try {
    // a real import(): the library is an ES module, and this file is bundled as CommonJS
    return await (new Function("s", "return import(s)") as (s: string) => Promise<Camoucore>)(LIBRARY);
  } catch (err) {
    // (inside the installed app's archive, Node's require() of an ES module still works)
    try {
      return createRequire(__filename)(LIBRARY) as Camoucore;
    } catch {
      throw err;
    }
  }
};

/** The config the library spread over CAMOU_CONFIG_1..N, in one object */
export const joinConfig = (env: Record<string, string>) =>
  JSON.parse(
    Object.keys(env)
      .filter((k) => /^CAMOU_CONFIG_\d+$/.test(k))
      .sort((a, b) => Number(a.split("_").pop()) - Number(b.split("_").pop()))
      .map((k) => env[k])
      .join(""),
  ) as Record<string, unknown>;

const draw = async (exe: string, input: IdentityInput): Promise<StealthIdentity> => {
  const { launchOptions } = await camoucore();
  const options = {
    executable_path: exe,
    os: input.os,
    headless: false,
    geoip: false,
    exclude_addons: ["UBO"],
    i_know_what_im_doing: true,
    config: {
      ...(input.cores ? { "navigator.hardwareConcurrency": input.cores } : {}),
      ...(input.screen ? { "screen.width": input.screen.width, "screen.height": input.screen.height } : {}),
    },
  };
  const o = await launchOptions(options).catch((err: Error) => {
    // a window drawn larger than this monitor: one of an ordinary size that fits it instead
    if (!/needs \d+ pixels/.test(err.message)) throw err;
    const d = input.display ?? { width: 1024, height: 768 };
    return launchOptions({ ...options, window: [Math.min(1280, d.width - 40), Math.min(720, d.height - 60)] });
  });
  const config = joinConfig(o.env);
  // add-ons and per-launch values are DiceLogin's own
  for (const k of ["addons", "timezone", "geolocation:latitude", "geolocation:longitude", "geolocation:accuracy"]) delete config[k];
  const prefs = Object.fromEntries(Object.entries(o.firefoxUserPrefs ?? {}).filter(([k]) => !SKIPPED_PREFS.has(k)));
  const env = o.env.FONTCONFIG_FILE ? { FONTCONFIG_FILE: o.env.FONTCONFIG_FILE } : undefined;
  return { v: 1, key: keyOf(input), config, prefs, ...(env ? { env } : {}) };
};

/** The profile's identity: the one kept in its folder, or a new one (kept for next time) */
export const stealthIdentity = async (dir: string, exe: string, input: IdentityInput, drawFn = draw): Promise<StealthIdentity> => {
  const file = path.join(dir, IDENTITY_FILE);
  try {
    const kept = JSON.parse(fs.readFileSync(file, "utf8")) as StealthIdentity;
    const fontsThere = !kept.env?.FONTCONFIG_FILE || fs.existsSync(kept.env.FONTCONFIG_FILE);
    if (kept.v === 1 && kept.key === keyOf(input) && kept.config && typeof kept.config === "object" && fontsThere) return kept;
  } catch {
    /* none yet */
  }
  const fresh = await drawFn(exe, input);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(fresh), "utf8");
  return fresh;
};

/** "de-DE" → the locale parts Camoucat takes */
const localeParts = (lang: string) => {
  try {
    const l = new Intl.Locale(lang).maximize();
    return { "locale:language": l.language, ...(l.region ? { "locale:region": l.region } : {}), ...(l.script ? { "locale:script": l.script } : {}) };
  } catch {
    return {};
  }
};

/** The identity with this start's values, as the browser reads it */
export const stealthConfig = (identity: StealthIdentity, live: LiveValues) => {
  const config: Record<string, unknown> = { ...identity.config, "window.devicePixelRatio": live.dpr };
  if (live.timezone) config.timezone = live.timezone;
  if (live.geolocation) {
    config["geolocation:latitude"] = live.geolocation.latitude;
    config["geolocation:longitude"] = live.geolocation.longitude;
    config["geolocation:accuracy"] = live.geolocation.accuracy;
  }
  if (live.language) Object.assign(config, { "navigator.language": live.language, ...localeParts(live.language) });
  if (live.publicIp && /^\d{1,3}(\.\d{1,3}){3}$/.test(live.publicIp)) config["webrtc:ipv4"] = live.publicIp;
  else if (live.publicIp?.includes(":")) config["webrtc:ipv6"] = live.publicIp;
  return config;
};

/** CAMOU_CONFIG_1..N: Windows keeps an environment variable under 2,048 characters, the others under 32,768 */
export const stealthEnv = (config: Record<string, unknown>, os = hostOs()) => {
  // ASCII only, so no character is split between two parts or changed by the system's code page
  const json = JSON.stringify(config).replace(/[\u007f-\uffff]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`);
  const size = os === "windows" ? 2047 : 32767;
  const env: Record<string, string> = {};
  for (let i = 0; i * size < json.length; i++) env[`CAMOU_CONFIG_${i + 1}`] = json.slice(i * size, (i + 1) * size);
  return env;
};
