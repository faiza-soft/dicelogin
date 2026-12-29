// Cookie export and editor for a profile on this computer.
//  - DiceCore open   → the profile's own DevTools pipe
//  - DiceCore closed → a short headless Chrome on the same profile folder (Chrome encrypts its cookie file
//                      with a Windows-user key, so we let Chrome read and write it)
//  - DiceFox         → cookies.sqlite (read from a copy; writing needs the profile closed)
import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from "electron";
import { spawn } from "child_process";
import fs from "fs";
import path from "path";
import { profilesRoot } from "./appSettings";
import { pickBrowser } from "./browsers";
import { CdpPipe } from "./cdpPipe";
import { fromCdp, readCookies, toCdp, type StoredCookie } from "./cookies";
import { readFirefoxCookies, replaceFirefoxCookies } from "./firefox";
import { runningInfo, withProfileBusy } from "./launcher";
import { isTrustedSender } from "./origins";
import { readSheetFile } from "./spreadsheet";
import { mt } from "./i18n";

type Engine = "chromium" | "firefox";
const ID_RE = /^[a-z0-9]{10,40}$/i;

const chromeDir = (id: string) => path.join(profilesRoot(), id);
const firefoxDir = (id: string) => path.join(profilesRoot(), `${id}-firefox`);

/** Headless Chrome on a closed profile, just long enough to run `fn` over its DevTools pipe */
const withHeadlessChrome = async <T>(id: string, fn: (cdp: CdpPipe) => Promise<T>) => {
  const { exe: chrome } = await pickBrowser("chromium", "auto", null);
  const proc = spawn(
    chrome,
    ["--headless=new", "--remote-debugging-pipe", `--user-data-dir=${chromeDir(id)}`, "--no-first-run", "--no-default-browser-check", "about:blank"],
    { stdio: ["ignore", "ignore", "ignore", "pipe", "pipe"] },
  );
  const exited = new Promise<void>((r) => proc.once("exit", () => r()));
  const cdp = new CdpPipe(proc);
  try {
    return await fn(cdp);
  } finally {
    try {
      await cdp.send("Browser.close", {}, 5000);
    } catch {
      proc.kill();
    }
    await Promise.race([exited, new Promise((r) => setTimeout(r, 5000))]);
  }
};

const chromeGet = async (cdp: CdpPipe) => {
  const { cookies } = await cdp.send<{ cookies: Parameters<typeof fromCdp>[0][] }>("Storage.getCookies", {}, 15000);
  return cookies.map(fromCdp);
};

const chromeReplace = async (cdp: CdpPipe, list: StoredCookie[]) => {
  await cdp.send("Storage.clearCookies", {}, 15000);
  for (let i = 0; i < list.length; i += 500) {
    await cdp.send("Storage.setCookies", { cookies: list.slice(i, i + 500).map(toCdp) }, 15000);
  }
};

export const getProfileCookies = async (id: string, engine: Engine): Promise<StoredCookie[]> => {
  if (!ID_RE.test(id)) throw new Error("Invalid profile.");
  if (engine === "firefox") return readFirefoxCookies(firefoxDir(id));

  const live = runningInfo(id);
  if (live?.cdp) return chromeGet(live.cdp);
  if (live) throw new Error("This profile was opened without DevTools access. Close it and try again.");
  if (!fs.existsSync(chromeDir(id))) return []; // never opened on this computer
  return withProfileBusy(id, () => withHeadlessChrome(id, chromeGet));
};

/** Replace the profile's whole cookie list (the editor sends everything it shows) */
export const setProfileCookies = async (id: string, engine: Engine, raw: string) => {
  if (!ID_RE.test(id)) throw new Error("Invalid profile.");
  const list = readCookies(raw);
  if (engine === "firefox") {
    if (runningInfo(id)) throw new Error("Close the profile first — Firefox keeps its cookies locked while it runs.");
    const { exe: firefox } = await pickBrowser("firefox", "auto", null);
    return withProfileBusy(id, async () => {
      await replaceFirefoxCookies(firefox, firefoxDir(id), JSON.stringify(list));
      return list.length;
    });
  }
  const live = runningInfo(id);
  if (live?.cdp) {
    await chromeReplace(live.cdp, list);
    return list.length;
  }
  if (live) throw new Error("This profile was opened without DevTools access. Close it and try again.");
  fs.mkdirSync(chromeDir(id), { recursive: true });
  await withProfileBusy(id, () => withHeadlessChrome(id, (cdp) => chromeReplace(cdp, list)));
  return list.length;
};

/** Add cookies to the profile's own (the same site, path and name: the new one wins); several profiles at once */
export const addProfileCookies = async (id: string, engine: Engine, raw: string) => {
  const incoming = readCookies(raw);
  if (!incoming.length) return 0;
  const key = (c: StoredCookie) => `${c.hostOnly ? "" : "."}${c.domain}|${c.path}|${c.name}`;
  const merged = new Map((await getProfileCookies(id, engine)).map((c) => [key(c), c]));
  for (const c of incoming) merged.set(key(c), c);
  await setProfileCookies(id, engine, JSON.stringify([...merged.values()]));
  return incoming.length;
};

// ─── IPC ─────────────────────────────────────────────────────

const guarded =
  <T>(fn: (...args: unknown[]) => Promise<T>) =>
  async (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    if (!isTrustedSender(event)) return { ok: false as const, error: "Not allowed." };
    try {
      return { ok: true as const, data: await fn(...args) };
    } catch (err) {
      return { ok: false as const, error: (err as Error).message };
    }
  };

const engineOf = (v: unknown): Engine => (v === "firefox" ? "firefox" : "chromium");

export function registerCookieIpc() {
  ipcMain.handle("cookies:get", guarded((id, engine) => getProfileCookies(String(id), engineOf(engine))));
  ipcMain.handle("cookies:set", guarded((id, engine, raw) => setProfileCookies(String(id), engineOf(engine), String(raw))));
  ipcMain.handle("cookies:add", guarded((id, engine, raw) => addProfileCookies(String(id), engineOf(engine), String(raw))));
  // Import: pick a .dicelogin (or JSON) file and read it (max 50 MB)
  ipcMain.handle(
    "files:open-text",
    guarded(async () => {
      const win = BrowserWindow.getFocusedWindow() ?? undefined;
      const result = await dialog.showOpenDialog(win!, {
        title: mt("Import profiles"),
        properties: ["openFile"],
        filters: [{ name: mt("DiceLogin profiles"), extensions: ["dicelogin", "json"] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const file = result.filePaths[0];
      if (fs.statSync(file).size > 50 * 1024 * 1024) throw new Error(mt("The file is larger than {size} MB.", { size: 50 }));
      return { name: path.basename(file), text: fs.readFileSync(file, "utf8") };
    }),
  );
  // Import from another tool: a CSV / TSV / TXT or Excel file → its rows (max 20 MB)
  ipcMain.handle(
    "files:open-sheet",
    guarded(async () => {
      const win = BrowserWindow.getFocusedWindow() ?? undefined;
      const result = await dialog.showOpenDialog(win!, {
        title: mt("Import profiles from a spreadsheet"),
        properties: ["openFile"],
        filters: [{ name: mt("Spreadsheet"), extensions: ["xlsx", "csv", "tsv", "txt"] }],
      });
      if (result.canceled || !result.filePaths[0]) return null;
      const file = result.filePaths[0];
      if (fs.statSync(file).size > 20 * 1024 * 1024) throw new Error(mt("The file is larger than {size} MB.", { size: 20 }));
      return { name: path.basename(file), rows: readSheetFile(file, fs.readFileSync(file)) };
    }),
  );
  // Export: the renderer formats the file, we only ask where to save it
  ipcMain.handle(
    "cookies:save-file",
    guarded(async (defaultName, content) => {
      const win = BrowserWindow.getFocusedWindow() ?? undefined;
      const name = String(defaultName).replace(/[\\/:*?"<>|]/g, "_").slice(0, 120) || "cookies.json";
      const ext = path.extname(name).slice(1) || "txt";
      const result = await dialog.showSaveDialog(win!, {
        title: mt("Save cookies"),
        defaultPath: name,
        filters: [{ name: ext.toUpperCase(), extensions: [ext] }],
      });
      if (result.canceled || !result.filePath) return { saved: false };
      fs.writeFileSync(result.filePath, String(content), "utf8");
      return { saved: true, path: result.filePath };
    }),
  );
}
