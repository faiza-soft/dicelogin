// The space profiles take on this computer, and emptying their cache (Settings and the Profiles page).
// Only cache goes: cookies, sign-ins, history, extensions and sites' own data stay. Open profiles are left alone.
import { ipcMain } from "electron";
import fs from "fs";
import path from "path";
import { profilesRoot } from "./appSettings";
import { guarded } from "./engines";
import { isProfileOpening, isProfileRunning, withProfileBusy } from "./launcher";
import { cacheSize, clearCache, sizeOf } from "./profileClean";

type Folder = { id: string; dir: string; engine: "chromium" | "firefox" };

/** The profile folders here: "<id>" (DiceCore) and "<id>-firefox" (DiceFox) */
export const profileFolders = (root: string): Folder[] =>
  (fs.existsSync(root) ? fs.readdirSync(root, { withFileTypes: true }) : []).flatMap((e) => {
    const m = e.isDirectory() ? /^([a-z0-9]{10,40})(-firefox)?$/i.exec(e.name) : null;
    return m ? [{ id: m[1], dir: path.join(root, e.name), engine: m[2] ? ("firefox" as const) : ("chromium" as const) }] : [];
  });

export const storageUsage = async () => {
  let total = 0;
  let cache = 0;
  for (const f of profileFolders(profilesRoot())) {
    total += await sizeOf(f.dir);
    cache += await cacheSize(f.dir, f.engine);
  }
  return { total, cache };
};

/** Cache alone: far fewer files to look at than storageUsage (the top bar asks for it again and again) */
export const cacheTotal = async () => {
  let cache = 0;
  for (const f of profileFolders(profilesRoot())) cache += await cacheSize(f.dir, f.engine);
  return cache;
};

/** Free space on the drive the profiles are kept on */
export const diskSpace = async () => {
  const root = profilesRoot();
  const s = await fs.promises.statfs(fs.existsSync(root) ? root : path.dirname(root));
  return { free: s.bavail * s.bsize, total: s.blocks * s.bsize };
};

/** ids: these profiles; null: every profile on this computer. skipped: profiles that are open or in use */
export const clearCaches = async (ids: string[] | null) => {
  const wanted = ids && new Set(ids);
  const skipped = new Set<string>();
  let freed = 0;
  for (const f of profileFolders(profilesRoot())) {
    if (wanted && !wanted.has(f.id)) continue;
    if (isProfileRunning(f.id) || isProfileOpening(f.id)) {
      skipped.add(f.id);
      continue;
    }
    try {
      // (it can't be opened meanwhile)
      freed += await withProfileBusy(f.id, () => clearCache(f.dir, f.engine));
    } catch (err) {
      skipped.add(f.id);
      console.error("Clearing a profile's cache failed:", (err as Error).message);
    }
  }
  return { freed, skipped: skipped.size };
};

let clearing: Promise<unknown> | null = null;

export function registerStorageIpc() {
  ipcMain.handle("storage:usage", guarded(() => storageUsage()));
  ipcMain.handle("storage:cache", guarded(() => cacheTotal()));
  ipcMain.handle("storage:disk", guarded(() => diskSpace()));
  ipcMain.handle(
    "storage:clear-cache",
    guarded(async (_e, ids) => {
      if (ids !== null && !(Array.isArray(ids) && ids.every((x) => typeof x === "string"))) throw new Error("Invalid profiles.");
      if (clearing) throw new Error("The cache is already being cleared.");
      const job = clearCaches(ids as string[] | null);
      clearing = job;
      try {
        return await job;
      } finally {
        clearing = null;
      }
    }),
  );
}
