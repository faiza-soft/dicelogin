// Window tools from the app: arrange the open DiceCore and DiceFox windows, and the synchronizer
import { BrowserWindow, ipcMain, screen, type IpcMainInvokeEvent } from "electron";
import { runningWindows, runningWithoutWindowTools } from "./launcher";
import { isTrustedSender } from "./origins";
import { arrangeWindows, startSync, type Synchronizer } from "./windowSync";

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

let sync: { mainId: string; followerIds: string[]; handle: Synchronizer } | null = null;

const notify = (state: { mainId: string; followerIds: string[] } | null, message?: string) => {
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send("windows:sync", { state, message });
};

const syncState = () => (sync?.handle.running ? { mainId: sync.mainId, followerIds: sync.followerIds } : null);

const stopSync = async (message?: string) => {
  const s = sync;
  sync = null;
  await s?.handle.stop();
  notify(null, message);
};

export function registerWindowIpc() {
  /** ids: which open profiles (all when empty); on the screen the DiceLogin window is on */
  ipcMain.handle(
    "windows:arrange",
    guarded(async (layout, ids) => {
      const wanted = Array.isArray(ids) && ids.length ? new Set(ids.map(String)) : null;
      const windows = runningWindows().filter((w) => !wanted || wanted.has(w.id));
      if (!windows.length) throw new Error("No open window to arrange.");
      const app = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
      const display = app ? screen.getDisplayMatching(app.getBounds()) : screen.getPrimaryDisplay();
      const moved = await arrangeWindows(windows, display.workArea, layout === "cascade" ? "cascade" : "grid");
      return { moved };
    }),
  );
  ipcMain.handle("windows:sync-state", guarded(() => syncState()));
  /** open DiceFox profiles that can't be arranged or synchronized (a Firefox without DiceLogin's script) */
  ipcMain.handle("windows:unsupported", guarded(() => runningWithoutWindowTools()));
  ipcMain.handle(
    "windows:sync-start",
    guarded(async (mainId, followerIds) => {
      const open = new Map(runningWindows().map((w) => [w.id, w]));
      const main = open.get(String(mainId));
      if (!main) throw new Error("The main profile isn't open.");
      const followers = (Array.isArray(followerIds) ? followerIds.map(String) : []).filter((id) => id !== main.id).flatMap((id) => (open.has(id) ? [open.get(id)!] : []));
      if (!followers.length) throw new Error("Choose at least one other open profile to follow the main one.");
      await stopSync();
      const handle = startSync(main, followers, (why) => void stopSync(why));
      sync = { mainId: main.id, followerIds: followers.map((f) => f.id), handle };
      notify(syncState());
      return syncState();
    }),
  );
  ipcMain.handle("windows:sync-stop", guarded(() => stopSync()));
}
