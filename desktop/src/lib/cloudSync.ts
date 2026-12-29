// Cloud sync, renderer side: talks to the backend (it has the session) and asks the main process
// to do the file work. Before open: bring this computer up to date. After close: save back.
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import api, { readStoredWorkspace } from "@/lib/api";
import { tr } from "@/i18n/t";

type Meta = { engine: string; cloudSync: boolean };

const sync = () => (typeof window !== "undefined" ? window.dicelogin?.sync : undefined);

const opened = new Map<string, Meta>();
const pushing = new Map<string, Promise<void>>();
let keyCache: { workspace: string | null; key: string } | null = null;
let unavailable = false; // plan without sync — don't ask again this session

const code = (err: unknown) => (err as AxiosError<{ error?: { code?: string } }>).response?.data?.error?.code;
const msg = (err: unknown) => (err as AxiosError<{ message?: string }>).response?.data?.message ?? (err as Error).message;

const getKey = async () => {
  const ws = readStoredWorkspace();
  if (keyCache && keyCache.workspace === ws) return keyCache.key;
  const { data } = await api.get<{ key: string }>("/sync/key");
  keyCache = { workspace: ws, key: data.key };
  return data.key;
};

const deviceName = async () => (await window.dicelogin?.app?.device?.())?.name ?? "";

const ok = <T,>(r: IpcResult<T>) => {
  if (!r.ok) throw new Error(r.error);
  return r.data;
};

/** Upload this computer's copy (after close, or before open when the last upload didn't finish) */
const push = async (id: string, meta: Meta, kind: "auto" | "manual" = "auto") => {
  const s = sync();
  if (!s) return;
  const key = await getKey();
  const prepared = ok(await s.prepare(id, meta.engine, key));
  try {
    const { data } = await api.post<{ id: string; uploadUrl: string }>(`/sync/profiles/${id}/snapshots`, {
      sizeBytes: prepared.sizeBytes,
      sha256: prepared.sha256,
      engine: meta.engine,
      kind,
      deviceName: await deviceName(),
    });
    ok(await s.upload(prepared.handle, data.uploadUrl));
    await api.post(`/sync/profiles/${id}/snapshots/${data.id}/commit`);
    ok(await s.done(id, meta.engine, data.id));
  } catch (err) {
    void s.discard(prepared.handle);
    throw err;
  }
};

const runPush = (id: string, meta: Meta, kind: "auto" | "manual" = "auto") => {
  const prev = pushing.get(id) ?? Promise.resolve();
  const next = prev.catch(() => undefined).then(() => push(id, meta, kind));
  pushing.set(id, next);
  void next.finally(() => pushing.get(id) === next && pushing.delete(id)).catch(() => undefined);
  return next;
};

const report = (err: unknown, what: string) => {
  const c = code(err);
  if (c === "PLAN_NO_SYNC") {
    unavailable = true;
    return;
  }
  if (c === "SYNC_OFF") return;
  // the browser engine couldn't be downloaded: opening it says so (with "Try again") — no second message
  if (/^Couldn.t download Dice|isn’t available to download/.test(msg(err))) return;
  toast(`${what}: ${msg(err)}`, { icon: "☁️", duration: 9000 });
};

/**
 * Before the browser starts. Never blocks opening — if the cloud can't be reached the profile
 * opens with this computer's data and a note.
 */
export const syncBeforeOpen = async (profile: { id: string; browserType: string; cloudSync?: boolean; clearOnClose?: string }) => {
  const s = sync();
  // a profile that wipes its cookies on close has no sign-ins to carry between computers
  const wipes = profile.clearOnClose === "cookies" || profile.clearOnClose === "all";
  const meta: Meta = { engine: profile.browserType === "firefox" ? "firefox" : "chromium", cloudSync: profile.cloudSync !== false && !wipes };
  opened.set(profile.id, meta);
  if (!s || !meta.cloudSync || unavailable) return;

  await pushing.get(profile.id)?.catch(() => undefined); // a save from the last close still running
  try {
    const state = ok(await s.state(profile.id, meta.engine));
    if (state.dirty) {
      // closed here last time but not uploaded — this computer has the newest data
      await runPush(profile.id, meta);
    } else {
      const { data } = await api.get<{
        snapshot: { id: string; sha256: string; engine: string; deviceName: string } | null;
        downloadUrl?: string;
      }>(`/sync/profiles/${profile.id}/snapshots/latest`);
      if (data.snapshot && data.downloadUrl && data.snapshot.id !== state.snapshotId && data.snapshot.engine === meta.engine) {
        const key = await getKey();
        const r = ok(await s.restore(profile.id, meta.engine, { id: data.snapshot.id, sha256: data.snapshot.sha256, url: data.downloadUrl }, key));
        if (r.restored) toast.success(data.snapshot.deviceName ? tr("Signed-in sessions synced from {device}", { device: data.snapshot.deviceName }) : tr("Signed-in sessions synced from the cloud"));
      }
    }
  } catch (err) {
    report(err, "Cloud sync skipped");
  }
  // from now on this computer has changes the cloud doesn't
  void s.markDirty(profile.id, meta.engine);
};

/** After the browser closed */
export const syncAfterClose = async (id: string) => {
  const meta = opened.get(id);
  opened.delete(id);
  if (!meta || !meta.cloudSync || !sync() || unavailable) return;
  try {
    await runPush(id, meta);
  } catch (err) {
    report(err, "Couldn't save this profile to the cloud (it will try again next time)");
  }
};

/** Profile menu → Back up now (profile must be closed) */
export const backupNow = async (id: string, browserType: string) => {
  await runPush(id, { engine: browserType === "firefox" ? "firefox" : "chromium", cloudSync: true }, "manual");
};

export const isSyncAvailable = () => !!sync();

/** After “Restore” in the backups list: forget this computer’s copy so the next open downloads the restored one */
export const forgetLocalCopy = async (id: string, browserType: string) => {
  await sync()?.done(id, browserType === "firefox" ? "firefox" : "chromium", "");
};
