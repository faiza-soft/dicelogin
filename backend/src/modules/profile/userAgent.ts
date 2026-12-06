// Fills what an API caller may leave out when creating a profile: OS, browser and a matching user agent.
// Keep the versions in step with desktop/src/constants/engines.ts (the browsers the app ships).

export type Engine = "chromium" | "firefox";

// Chrome and Firefox ship a new major version every 4 weeks; counting forward from one known
// release keeps the list current by itself.
const RELEASE_DAYS = 28;
const ANCHOR: Record<Engine, { major: number; date: number }> = {
  chromium: { major: 158, date: Date.UTC(2026, 11, 1) },
  firefox: { major: 161, date: Date.UTC(2026, 11, 1) },
};
const VERSION_COUNT = 10;
/** a random version is one of the newest few, like real up-to-date browsers */
const AUTO_POOL = 3;

/** the versions offered for this browser today, newest first */
export const engineVersions = (engine: Engine, now = Date.now()): number[] => {
  const a = ANCHOR[engine];
  const stable = a.major + Math.max(0, Math.floor((now - a.date) / (RELEASE_DAYS * 86_400_000)));
  return Array.from({ length: VERSION_COUNT }, (_, i) => stable - i);
};
export const OS_TYPES = ["windows", "mac", "linux", "android", "ios"] as const;
export type OsType = (typeof OS_TYPES)[number];

const OS_TOKENS: Record<OsType, string> = {
  windows: "Windows NT 10.0; Win64; x64",
  mac: "Macintosh; Intel Mac OS X 10_15_7",
  linux: "X11; Linux x86_64",
  android: "Linux; Android 14; Pixel 8",
  ios: "iPhone; CPU iPhone OS 17_4 like Mac OS X",
};

export const DEFAULT_OS_VERSION: Record<OsType, string> = {
  windows: "11",
  mac: "15",
  linux: "ubuntu-24.04",
  android: "14",
  ios: "17",
};

const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
const int = (min: number, max: number) => min + Math.floor(Math.random() * (max - min + 1));

export const asEngine = (v: unknown): Engine => (v === "firefox" ? "firefox" : "chromium");
export const asOs = (v: unknown): OsType => (OS_TYPES.includes(v as OsType) ? (v as OsType) : "windows");

/** a browser version the app ships: the one asked for if it is one, else a random one */
export const engineVersion = (engine: Engine, asked?: unknown): number => {
  const n = Number(asked);
  const list = engineVersions(engine);
  return list.includes(n) ? n : pick(list.slice(0, AUTO_POOL));
};

/** a user agent for this browser, OS and major version — same shapes as the desktop app builds */
export const buildUserAgent = (engine: Engine, os: OsType, major: number): string => {
  const osStr = OS_TOKENS[os];
  if (engine === "chromium") {
    const full = `${major}.0.${int(1000, 9999)}.${int(0, 199)}`;
    if (os === "android") return `Mozilla/5.0 (${osStr}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${full} Mobile Safari/537.36`;
    if (os === "ios") return `Mozilla/5.0 (${osStr}) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/${full} Mobile/15E148 Safari/604.1`;
    return `Mozilla/5.0 (${osStr}) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${full} Safari/537.36`;
  }
  if (os === "android") return `Mozilla/5.0 (Android 14; Mobile; rv:${major}.0) Gecko/${major}.0 Firefox/${major}.0`;
  if (os === "ios") return `Mozilla/5.0 (${osStr}) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/${major}.0 Mobile/15E148 Safari/604.1`;
  return `Mozilla/5.0 (${osStr}; rv:${major}.0) Gecko/20100101 Firefox/${major}.0`;
};
