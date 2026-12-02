// Desktop-only settings (userData/settings.json): Chrome / Firefox path override।
// Settings page এখান থেকে app info নেয়, Chrome বাছে, profile data folder খোলে।
import { app, dialog, ipcMain, shell, BrowserWindow, type IpcMainInvokeEvent } from "electron";
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { isTrustedSender } from "./origins";

type Settings = { chromePath?: string; firefoxPath?: string; deviceId?: string };

const file = () => path.join(app.getPath("userData"), "settings.json");

export const readSettings = (): Settings => {
  try {
    return JSON.parse(fs.readFileSync(file(), "utf-8")) as Settings;
  } catch {
    return {};
  }
};

const writeSettings = (s: Settings) => fs.writeFileSync(file(), JSON.stringify(s, null, 2), "utf-8");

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

/** Chrome খোঁজা: settings → CHROMIUM_PATH → Windows-এর সাধারণ জায়গা */
export const findChrome = (): string | null => {
  const custom = readSettings().chromePath;
  const candidates = [
    custom,
    process.env.CHROMIUM_PATH,
    path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env.LOCALAPPDATA ?? "", "Google\\Chrome\\Application\\chrome.exe"),
    path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Chromium\\Application\\chrome.exe"),
  ].filter((p): p is string => !!p);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
};

/** Firefox খোঁজা: settings → FIREFOX_PATH → Windows-এর সাধারণ জায়গা */
export const findFirefox = (): string | null => {
  const custom = readSettings().firefoxPath;
  const candidates = [
    custom,
    process.env.FIREFOX_PATH,
    path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Mozilla Firefox\\firefox.exe"),
    path.join(process.env["PROGRAMFILES(X86)"] ?? "C:\\Program Files (x86)", "Mozilla Firefox\\firefox.exe"),
    path.join(process.env.LOCALAPPDATA ?? "", "Mozilla Firefox\\firefox.exe"),
  ].filter((p): p is string => !!p);
  return candidates.find((p) => fs.existsSync(p)) ?? null;
};

const info = () => ({
  version: app.getVersion(),
  chromePath: findChrome(),
  chromeIsCustom: !!readSettings().chromePath,
  firefoxPath: findFirefox(),
  firefoxIsCustom: !!readSettings().firefoxPath,
  profilesDir: profilesRoot(),
});

/** chrome.exe / firefox.exe বাছাই dialog */
const chooseExe = async (event: IpcMainInvokeEvent, key: "chromePath" | "firefoxPath", exe: string, label: string) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const result = await dialog.showOpenDialog(win!, {
    title: `Choose ${exe}`,
    properties: ["openFile"],
    filters: [{ name: label, extensions: ["exe"] }],
  });
  const picked = result.filePaths[0];
  if (!result.canceled && picked && path.basename(picked).toLowerCase() === exe && fs.existsSync(picked)) {
    writeSettings({ ...readSettings(), [key]: picked });
  }
  return info();
};

/** A folder on this computer (e.g. a profile's download folder) — null if cancelled */
const chooseFolder = async (event: IpcMainInvokeEvent, title: unknown) => {
  const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
  const result = await dialog.showOpenDialog(win!, {
    title: typeof title === "string" ? title.slice(0, 100) : "Choose a folder",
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

  ipcMain.handle("app:choose-chrome", guard((event) => chooseExe(event, "chromePath", "chrome.exe", "Chrome")));
  ipcMain.handle("app:reset-chrome", guard(() => resetExe("chromePath")));
  ipcMain.handle("app:choose-firefox", guard((event) => chooseExe(event, "firefoxPath", "firefox.exe", "Firefox")));
  ipcMain.handle("app:reset-firefox", guard(() => resetExe("firefoxPath")));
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
