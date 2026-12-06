// DiceLogin browser names. Engine নাম পাশে লেখা থাকে — আমরা stock engine ব্যবহার করি, তাই সৎ থাকা।
export type Engine = "chromium" | "firefox";

/** How many versions each browser offers (newest first) */
export const VERSION_COUNT = 10;
/** "Auto" picks among this many newest versions, so profiles look like up-to-date browsers */
export const AUTO_POOL = 3;

// Chrome and Firefox ship a new major version every 4 weeks. From one known release we count
// forward by date, so the list moves on by itself — no app update needed for a new version.
// Keep in step with backend/src/modules/profile/userAgent.ts.
const RELEASE_DAYS = 28;
const ANCHOR = { chromium: { major: 158, date: Date.UTC(2026, 11, 1) }, firefox: { major: 161, date: Date.UTC(2026, 11, 1) } };

/** Today's stable major version of this browser (estimated from the release cycle) */
export const stableMajor = (engine: Engine, now = Date.now()) => {
  const a = ANCHOR[engine];
  return a.major + Math.max(0, Math.floor((now - a.date) / (RELEASE_DAYS * 86_400_000)));
};

/** The newest versions, newest first; `stable` overrides the estimate (e.g. Google's live list) */
export const engineVersions = (engine: Engine, stable = stableMajor(engine)) =>
  Array.from({ length: VERSION_COUNT }, (_, i) => stable - i);

export const ENGINES: Record<Engine, { name: string; engine: string; available: boolean; note?: string; readonly versions: number[] }> = {
  chromium: {
    name: "DiceCore",
    engine: "Chromium",
    available: true,
    get versions() {
      return engineVersions("chromium");
    },
  },
  // Firefox install থাকতে হয় (Settings-এ firefox.exe বাছা যায়)
  firefox: {
    name: "DiceFox",
    engine: "Firefox",
    available: true,
    get versions() {
      return engineVersions("firefox");
    },
  },
};

/** API-র browserType ("chromium" | "firefox") → "DiceCore" / "DiceFox" */
export const engineName = (browserType: string) =>
  ENGINES[(browserType === "firefox" ? "firefox" : "chromium") as Engine].name;
