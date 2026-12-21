// "When the profile closes, clear …" — runs after the browser has exited, never while it runs.
import fs from "fs";
import path from "path";

export type ClearMode = "none" | "cookies" | "cache" | "all";

const CHROME: Record<Exclude<ClearMode, "none" | "all">, string[]> = {
  cookies: [
    "Default/Network/Cookies",
    "Default/Network/Cookies-journal",
    "Default/Cookies",
    "Default/Cookies-journal",
    ".dicelogin-cookies", // imported cookies go back in on the next open
  ],
  cache: [
    "Default/Cache",
    "Default/Code Cache",
    "Default/GPUCache",
    "Default/DawnGraphiteCache",
    "Default/DawnWebGPUCache",
    "Default/Service Worker/CacheStorage",
    "GrShaderCache",
    "ShaderCache",
    "GraphiteDawnCache",
  ],
};

const FIREFOX: Record<Exclude<ClearMode, "none" | "all">, string[]> = {
  cookies: ["cookies.sqlite", "cookies.sqlite-wal", "cookies.sqlite-shm", ".dicelogin-cookies"],
  cache: ["cache2", "startupCache", "thumbnails", "shader-cache"],
};

/** In the folder of a quick (temporary) profile, so what a crash leaves behind is found and deleted */
const QUICK_MARK = ".dicelogin-quick";
export const markQuick = (dir: string) => fs.writeFileSync(path.join(dir, QUICK_MARK), "");

/** At app start: delete the folders of quick profiles that didn't get to close properly */
export const removeQuickLeftovers = (root: string) => {
  let removed = 0;
  for (const name of fs.existsSync(root) ? fs.readdirSync(root) : []) {
    const dir = path.join(root, name);
    if (!fs.existsSync(path.join(dir, QUICK_MARK))) continue;
    try {
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 2, retryDelay: 200 });
      removed++;
    } catch (err) {
      // its browser may still be running; the mark could already be gone, so put it back for next time
      if (fs.existsSync(dir)) markQuick(dir);
      console.error("Deleting a quick profile's data failed:", (err as Error).message);
    }
  }
  return removed;
};

export const isClearMode = (v: unknown): v is ClearMode => v === "none" || v === "cookies" || v === "cache" || v === "all";

/** Delete the chosen parts of a closed profile's folder. Returns how many items were removed. */
export const clearProfileData = (dir: string, engine: "chromium" | "firefox", mode: ClearMode) => {
  if (mode === "none" || !fs.existsSync(dir)) return 0;
  if (mode === "all") {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
    return 1;
  }
  const list = (engine === "firefox" ? FIREFOX : CHROME)[mode];
  let removed = 0;
  for (const rel of list) {
    const target = path.join(dir, rel);
    // never leave the profile folder
    if (!target.startsWith(dir + path.sep)) continue;
    if (fs.existsSync(target)) {
      fs.rmSync(target, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
      removed++;
    }
  }
  return removed;
};
