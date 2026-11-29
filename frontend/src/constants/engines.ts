// DiceLogin browser names. Engine নাম পাশে লেখা থাকে — আমরা stock engine ব্যবহার করি, তাই সৎ থাকা।
export type Engine = "chromium" | "firefox";

export const ENGINES: Record<
  Engine,
  { name: string; engine: string; versions: number[]; available: boolean; note?: string }
> = {
  chromium: { name: "DiceCore", engine: "Chromium", versions: [146, 145, 144], available: true },
  firefox: {
    name: "DiceFox",
    engine: "Firefox",
    versions: [147, 141, 135],
    available: false,
    note: "Launching Firefox-based profiles is coming soon.",
  },
};

/** API-র browserType ("chromium" | "firefox") → "DiceCore" / "DiceFox" */
export const engineName = (browserType: string) =>
  ENGINES[(browserType === "firefox" ? "firefox" : "chromium") as Engine].name;
