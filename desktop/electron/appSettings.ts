// Desktop-only settings (userData/settings.json): Chrome / Firefox path override।
// Settings page এখান থেকে app info নেয়, Chrome বাছে, profile data folder খোলে।
import { app, dialog, ipcMain, shell, BrowserWindow, type IpcMainInvokeEvent } from "electron";
import { browserPicker, chromeCandidates, firefoxCandidates } from "./platform";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { isTrustedSender } from "./origins";
import { mt, setMainLang } from "./i18n";

/**
 * auto: new versions and fixes download by themselves; ask: fixes by themselves, a new version once the user
 * says so; off: only what is chosen in Settings
 */
export type EngineUpdates = "auto" | "ask" | "off";
const ENGINE_UPDATES: unknown[] = ["auto", "ask", "off"];

type Settings = {
  chromePath?: string;
  firefoxPath?: string;
  deviceId?: string;
  /** use the Chrome / Firefox installed on this computer instead of DiceLogin's own engines (off by default) */
  useSystemBrowsers?: boolean;
  /** how engines are updated (see EngineUpdates; "ask" by default) */
  engineUpdates?: EngineUpdates;
  /** before engineUpdates: false = nothing in the background */
  autoUpdateEngines?: boolean;
  /** DiceFox profiles on Auto open in the stealth engine (stealthFox.ts; on by default) */
  stealthFox?: boolean;
  /** DiceCore profiles on Auto open in DiceLogin's own Chromium (ownEngine.ts; off by default) */
  stealthCore?: boolean;
  /** interface size (zoom factor), see zoom.ts */
  uiZoom?: number;
};

const file = () => path.join(app.getPath("userData"), "settings.json");

export const readSettings = (): Settings => {
  try {
    return JSON.parse(fs.readFileSync(file(), "utf-8")) as Settings;
  } catch {
    return {};
  }
};

export const writeSettings = (s: Settings) => fs.writeFileSync(file(), JSON.stringify(s, null, 2), "utf-8");

export const profilesRoot = () => path.join(app.getPath("userData"), "profiles");

/** এই PC-র স্থায়ী id (প্রথমবার তৈরি) ও নাম — কোন profile কোন PC-তে খোলা তা জানাতে */
export const device = () => {
  const s = readSettings();
  let id = s.deviceId;
  if (!id || !/^[a-zA-Z0-9-]{8,64}$/.test(id)) {
    id = crypto.randomUUID();
    writeSettings({ ...s, deviceId: id });
  }
  return { id, name: os.hostname().slice(0, 80) || "This computer" };
};

/** Chrome: the one chosen in Settings → CHROMIUM_PATH → the usual places on this system */
export const findChrome = (): string | null => {
  const candidates = [readSettings().chromePath, process.env.CHROMIUM_PATH, ...chromeCandidates()].filter((p): p is string => !!p);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
};

/** Firefox: the one chosen in Settings → FIREFOX_PATH → the usual places on this system */
export const findFirefox = (): string | null => {
  const candidates = [readSettings().firefoxPath, process.env.FIREFOX_PATH, ...firefoxCandidates()].filter((p): p is string => !!p);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
};

/** The engine choices shown in Settings → Browser engines */
export const engineSettings = () => {
  const s = readSettings();
  return { useSystemBrowsers: s.useSystemBrowsers === true, engineUpdates: s.engineUpdates ?? (s.autoUpdateEngines === false ? ("off" as const) : ("ask" as const)), stealthFox: s.stealthFox !== false, stealthCore: s.stealthCore === true };
};

const info = () => ({
  version: app.getVersion(),
  chromePath: findChrome(),
  chromeIsCustom: !!readSettings().chromePath,
  firefoxPath: findFirefox(),
  firefoxIsCustom: !!readSettings().firefoxPath,
  profilesDir: profilesRoot(),
});

/** Choose the Chrome / Firefox program (chrome.exe on Windows, the .app on a Mac, the program on Linux) */
const chooseExe = async (event: IpcMainInvokeEvent, key: "chromePath" | "firefoxPath", kind: "chrome" | "firefox") => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const picker = browserPicker(kind);
  const result = await dialog.showOpenDialog(win!, { title: picker.title, properties: picker.properties, filters: picker.filters });
  const picked = result.filePaths[0];
  const program = !result.canceled && picked ? picker.resolve(picked) : null;
  if (program && fs.existsSync(program)) writeSettings({ ...readSettings(), [key]: program });
  return info();
};

/** A folder on this computer (e.g. a profile's download folder) — null if cancelled */
const chooseFolder = async (event: IpcMainInvokeEvent, title: unknown) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const result = await dialog.showOpenDialog(win!, {
    title: typeof title === "string" ? title.slice(0, 100) : mt("Choose a folder"),
    properties: ["openDirectory", "createDirectory"],
  });
  return result.canceled ? null : (result.filePaths[0] ?? null);
};

const resetExe = (key: "chromePath" | "firefoxPath") => {
  const next = { ...readSettings() };
  delete next[key];
  writeSettings(next);
  return info();
};

const guard =
  <T>(fn: (event: IpcMainInvokeEvent) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent) =>
    isTrustedSender(event) ? fn(event) : null;

export function registerSettingsIpc() {
  ipcMain.handle("app:info", guard(() => info()));
  ipcMain.handle("app:device", guard(() => device()));

  ipcMain.handle("app:choose-chrome", guard((event) => chooseExe(event, "chromePath", "chrome")));
  ipcMain.handle("app:reset-chrome", guard(() => resetExe("chromePath")));
  ipcMain.handle("app:choose-firefox", guard((event) => chooseExe(event, "firefoxPath", "firefox")));
  ipcMain.handle("app:reset-firefox", guard(() => resetExe("firefoxPath")));
  ipcMain.handle("app:engine-settings", guard(() => engineSettings()));
  ipcMain.handle("app:set-engine-settings", (event, next: unknown) => {
    if (!isTrustedSender(event)) return null;
    const n = (next ?? {}) as Record<string, unknown>;
    const s = readSettings();
    if (typeof n.useSystemBrowsers === "boolean") s.useSystemBrowsers = n.useSystemBrowsers;
    if (ENGINE_UPDATES.includes(n.engineUpdates)) s.engineUpdates = n.engineUpdates as EngineUpdates;
    if (typeof n.stealthFox === "boolean") s.stealthFox = n.stealthFox;
    if (typeof n.stealthCore === "boolean") s.stealthCore = n.stealthCore;
    writeSettings(s);
    return engineSettings();
  });
  ipcMain.handle("app:set-lang", (event, lang: unknown) => {
    if (isTrustedSender(event)) setMainLang(lang);
  });
  ipcMain.handle("app:choose-folder", (event, title: unknown) => (isTrustedSender(event) ? chooseFolder(event, title) : null));

  ipcMain.handle(
    "app:open-profiles-folder",
    guard(async () => {
      fs.mkdirSync(profilesRoot(), { recursive: true });
      await shell.openPath(profilesRoot());
      return true;
    }),
  );
}
