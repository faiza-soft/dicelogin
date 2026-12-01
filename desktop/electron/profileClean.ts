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
