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
    "GrShaderCache",
    "ShaderCache",
    "GraphiteDawnCache",
    "GPUPersistentCache",
    // the packages of Chrome parts that are already unpacked, and usage numbers nobody reads
    "component_crx_cache",
    "BrowserMetrics",
    // not "Service Worker/CacheStorage": sites keep their own offline data there
  ],
};

/** After every close: never needed again */
const CHROME_LEFTOVERS = ["component_crx_cache", "BrowserMetrics"];
/** Made again on this computer, without downloading; Chrome lets them grow, so they go once they are big */
const CHROME_REBUILT = ["Default/Code Cache", "Default/GPUCache", "Default/DawnGraphiteCache", "Default/DawnWebGPUCache", "GrShaderCache", "ShaderCache", "GraphiteDawnCache", "GPUPersistentCache"];
const REBUILT_LIMIT_BYTES = 50 * 1024 * 1024;

/**
 * How much of the pages' files (pictures, scripts) one profile keeps; the browser itself drops the oldest.
 * Without it Chrome goes to about 330 MB in each profile. Not emptied at every close: sites would download
 * everything again, through the profile's proxy.
 */
export const PAGE_CACHE_LIMIT_MB = 100;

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

/** Bytes in a file or folder (0 if it isn't there); links aren't followed */
export const sizeOf = async (target: string): Promise<number> => {
  try {
    const st = await fs.promises.lstat(target);
    if (!st.isDirectory()) return st.isFile() ? st.size : 0;
    let total = 0;
    for (const name of await fs.promises.readdir(target)) total += await sizeOf(path.join(target, name));
    return total;
  } catch {
    return 0; // gone meanwhile
  }
};

const sum = async (dir: string, list: string[]) => {
  let total = 0;
  for (const rel of list) total += await sizeOf(path.join(dir, rel));
  return total;
};
const removeAll = async (dir: string, list: string[]) => {
  for (const rel of list) await fs.promises.rm(path.join(dir, rel), { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
};

const cacheOf = (engine: "chromium" | "firefox") => (engine === "firefox" ? FIREFOX : CHROME).cache;

/** Bytes of cache in a profile's folder */
export const cacheSize = (dir: string, engine: "chromium" | "firefox") => sum(dir, cacheOf(engine));

/** Empty the cache of a closed profile: cookies, sign-ins, history and sites' own data stay. Returns the bytes freed */
export const clearCache = async (dir: string, engine: "chromium" | "firefox") => {
  const before = await cacheSize(dir, engine);
  await removeAll(dir, cacheOf(engine));
  return before;
};

/** After a profile closes, whatever its "When closed" setting */
export const trimProfile = async (dir: string, engine: "chromium" | "firefox") => {
  if (engine === "firefox") {
    // Firefox stops at the limit but doesn't shrink a cache from before there was one: that goes once
    if ((await sum(dir, ["cache2"])) > PAGE_CACHE_LIMIT_MB * 1.5 * 1024 * 1024) await removeAll(dir, ["cache2"]);
    return;
  }
  await removeAll(dir, CHROME_LEFTOVERS);
  if ((await sum(dir, CHROME_REBUILT)) > REBUILT_LIMIT_BYTES) await removeAll(dir, CHROME_REBUILT);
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
