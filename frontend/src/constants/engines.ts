// DiceLogin browser names. Engine নাম পাশে লেখা থাকে — আমরা stock engine ব্যবহার করি, তাই সৎ থাকা।
export type Engine = "chromium" | "firefox";

export const ENGINES: Record<
  Engine,
  { name: string; engine: string; versions: number[]; available: boolean; note?: string }
> = {
  chromium: { name: "DiceCore", engine: "Chromium", versions: [146, 145, 144], available: true },
  // Firefox install থাকতে হয় (Settings-এ firefox.exe বাছা যায়)
  firefox: { name: "DiceFox", engine: "Firefox", versions: [160, 159, 158], available: true },
};

/** API-র browserType ("chromium" | "firefox") → "DiceCore" / "DiceFox" */
export const engineName = (browserType: string) =>
  ENGINES[(browserType === "firefox" ? "firefox" : "chromium") as Engine].name;
