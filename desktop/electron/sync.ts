// Cloud sync on this computer. The renderer talks to the backend (it holds the session);
// this side does the file work: pack + encrypt on close, download + unpack before open.
// Upload / download URLs are short-lived signed links, so no session is needed here.
import { ipcMain, type IpcMainInvokeEvent } from "electron";
import fs from "fs";
import https from "https";
import http from "http";
import os from "os";
import path from "path";
import { profilesRoot } from "./appSettings";
import { getProfileCookies } from "./profileCookies";
import { isProfileRunning, withProfileBusy } from "./launcher";
import { isTrustedSender } from "./origins";
import { createSnapshot, fileSha256, restoreSnapshot, type Engine } from "./syncArchive";
import { setPendingCookies } from "./syncState";

const ID_RE = /^[a-z0-9]{10,40}$/i;

const dirOf = (id: string, engine: Engine) => path.join(profilesRoot(), engine === "firefox" ? `${id}-firefox` : id);
const markerFile = (id: string, engine: Engine) => path.join(dirOf(id, engine), ".dicelogin-sync.json");

type Marker = { snapshotId: string | null; dirty: boolean; at: number };

export const readMarker = (id: string, engine: Engine): Marker => {
  try {
    return JSON.parse(fs.readFileSync(markerFile(id, engine), "utf8")) as Marker;
  } catch {
    return { snapshotId: null, dirty: false, at: 0 };
  }
};

const writeMarker = (id: string, engine: Engine, m: Partial<Marker>) => {
  const next = { ...readMarker(id, engine), ...m, at: Date.now() };
  fs.mkdirSync(dirOf(id, engine), { recursive: true });
  fs.writeFileSync(markerFile(id, engine), JSON.stringify(next), "utf8");
  return next;
};

/** Stream a URL to a file (http for the local dev driver, https otherwise) */
const download = (url: string, file: string) =>
  new Promise<void>((resolve, reject) => {
    const get = url.startsWith("https:") ? https.get : http.get;
    const req = get(url, (res) => {
      if ((res.statusCode ?? 0) >= 400) {
        res.resume();
        reject(new Error(`Download failed (${res.statusCode})`));
        return;
      }
      const out = fs.createWriteStream(file);
      res.pipe(out);
      out.on("finish", () => resolve());
      out.on("error", reject);
      res.on("error", reject);
    });
    req.setTimeout(120_000, () => req.destroy(new Error("Download timed out")));
    req.on("error", reject);
  });

const upload = (url: string, file: string) =>
  new Promise<void>((resolve, reject) => {
    const size = fs.statSync(file).size;
    const u = new URL(url);
    const mod = u.protocol === "https:" ? https : http;
    const req = mod.request(
      u,
      { method: "PUT", headers: { "Content-Type": "application/octet-stream", "Content-Length": String(size) } },
      (res) => {
        res.resume();
        if ((res.statusCode ?? 0) >= 300) reject(new Error(`Upload failed (${res.statusCode})`));
        // wait for the file to be closed too — on Windows an open file can't be deleted yet
        else res.on("end", () => (closed ? resolve() : src.once("close", () => resolve())));
      },
    );
    req.setTimeout(300_000, () => req.destroy(new Error("Upload timed out")));
    req.on("error", reject);
    let closed = false;
    const src = fs.createReadStream(file).on("error", reject).on("close", () => (closed = true));
    src.pipe(req);
  });

/** The temp copy is ours; a failed delete (Windows may still hold it a moment) must not fail the backup */
const removeTemp = (file: string) => {
  try {
    fs.rmSync(path.dirname(file), { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {
    // left in the system temp folder
  }
};

// ─── steps the renderer calls ────────────────────────────────

/** Before open: download + unpack the newest cloud copy unless this computer already has it */
export const restoreFromCloud = async (
  id: string,
  engine: Engine,
  snap: { id: string; sha256: string; url: string },
  keyB64: string,
) => {
  if (readMarker(id, engine).snapshotId === snap.id) return { restored: false };
  if (isProfileRunning(id)) throw new Error("The profile is open.");
  return withProfileBusy(id, async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-down-"));
    try {
      const file = path.join(tmpDir, "snapshot.bin");
      await download(snap.url, file);
      if ((await fileSha256(file)) !== snap.sha256) throw new Error("The cloud copy was damaged in transit.");
      const cookies = await restoreSnapshot(file, dirOf(id, engine), engine, keyB64);
      if (cookies && engine === "chromium") setPendingCookies(id, cookies);
      writeMarker(id, engine, { snapshotId: snap.id, dirty: false });
      return { restored: true };
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
};

/** Mark "changed here, not yet uploaded" — set on open, cleared after a successful upload */
export const markDirty = (id: string, engine: Engine) => writeMarker(id, engine, { dirty: true });

const prepared = new Map<string, { file: string; id: string; engine: Engine }>();

/** After close: pack + encrypt. Returns a handle to upload with. */
export const prepareSnapshot = async (id: string, engine: Engine, keyB64: string) => {
  if (isProfileRunning(id)) throw new Error("The profile is still open.");
  const dir = dirOf(id, engine);
  if (!fs.existsSync(dir)) throw new Error("Nothing to back up on this computer yet.");
  // Chrome's cookie file only opens for this Windows user — read the cookies through Chrome itself
  const cookies = engine === "chromium" ? JSON.stringify(await getProfileCookies(id, engine)) : null;
  const snap = await withProfileBusy(id, () => createSnapshot(dir, engine, keyB64, cookies));
  const handle = `${id}:${Date.now()}`;
  prepared.set(handle, { file: snap.file, id, engine });
  return { handle, sizeBytes: snap.size, sha256: snap.sha256 };
};

export const uploadSnapshot = async (handle: string, url: string) => {
  const p = prepared.get(handle);
  if (!p) throw new Error("Nothing prepared to upload.");
  try {
    await upload(url, p.file);
  } finally {
    prepared.delete(handle);
    removeTemp(p.file);
  }
};

export const discardSnapshot = (handle: string) => {
  const p = prepared.get(handle);
  if (!p) return;
  prepared.delete(handle);
  removeTemp(p.file);
};

/**
 * A profile moved to another account: its browser data leaves this computer too.
 * Skips a profile whose browser is open (the next app start tries again).
 */
export const forgetProfiles = async (ids: string[]) => {
  const removed: string[] = [];
  for (const id of ids) {
    if (isProfileRunning(id)) continue;
    try {
      await withProfileBusy(id, async () => {
        for (const engine of ["chromium", "firefox"] as const) await fs.promises.rm(dirOf(id, engine), { recursive: true, force: true });
      });
      removed.push(id);
    } catch {
      // busy (a backup or restore running): next time
    }
  }
  return removed;
};

// ─── IPC ─────────────────────────────────────────────────────

const guarded =
  <T>(fn: (...args: unknown[]) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!isTrustedSender(event)) return { ok: false as const, error: "Not allowed." };
    try {
      return { ok: true as const, data: await fn(...args) };
    } catch (err) {
      return { ok: false as const, error: (err as Error).message };
    }
  };

const checkId = (v: unknown) => {
  if (typeof v !== "string" || !ID_RE.test(v)) throw new Error("Invalid profile.");
  return v;
};
const engineOf = (v: unknown): Engine => (v === "firefox" ? "firefox" : "chromium");

export function registerSyncIpc() {
  ipcMain.handle("sync:state", guarded((id, engine) => readMarker(checkId(id), engineOf(engine))));
  ipcMain.handle("sync:mark-dirty", guarded((id, engine) => markDirty(checkId(id), engineOf(engine))));
  ipcMain.handle(
    "sync:restore",
    guarded((id, engine, snap, key) =>
      restoreFromCloud(checkId(id), engineOf(engine), snap as { id: string; sha256: string; url: string }, String(key)),
    ),
  );
  ipcMain.handle("sync:prepare", guarded((id, engine, key) => prepareSnapshot(checkId(id), engineOf(engine), String(key))));
  ipcMain.handle("sync:upload", guarded((handle, url) => uploadSnapshot(String(handle), String(url))));
  ipcMain.handle("sync:discard", guarded((handle) => discardSnapshot(String(handle))));
  ipcMain.handle(
    "sync:forget",
    guarded((ids) => {
      if (!Array.isArray(ids) || ids.length > 500) throw new Error("Invalid profiles.");
      return forgetProfiles(ids.map(checkId));
    }),
  );
  ipcMain.handle(
    "sync:done",
    guarded((id, engine, snapshotId) => writeMarker(checkId(id), engineOf(engine), { snapshotId: String(snapshotId), dirty: false })),
  );
}
