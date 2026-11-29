// Desktop-only settings (userData/settings.json): Chrome path override।
// Settings page এখান থেকে app info নেয়, Chrome বাছে, profile data folder খোলে।
import { app, dialog, ipcMain, shell, BrowserWindow, type IpcMainInvokeEvent } from "electron";
import fs from "fs";
import path from "path";
import { isTrustedSender } from "./origins";

type Settings = { chromePath?: string };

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

const info = () => ({
  version: app.getVersion(),
  chromePath: findChrome(),
  chromeIsCustom: !!readSettings().chromePath,
  profilesDir: profilesRoot(),
});

const guard =
  <T>(fn: (event: IpcMainInvokeEvent) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent) =>
    isTrustedSender(event) ? fn(event) : null;

export function registerSettingsIpc() {
  ipcMain.handle("app:info", guard(() => info()));

  ipcMain.handle(
    "app:choose-chrome",
    guard(async (event) => {
      const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
      const result = await dialog.showOpenDialog(win!, {
        title: "Choose chrome.exe",
        properties: ["openFile"],
        filters: [{ name: "Chrome", extensions: ["exe"] }],
      });
      const picked = result.filePaths[0];
      if (!result.canceled && picked && /chrome\.exe$/i.test(picked) && fs.existsSync(picked)) {
        writeSettings({ ...readSettings(), chromePath: picked });
      }
      return info();
    }),
  );

  ipcMain.handle(
    "app:reset-chrome",
    guard(() => {
      const { chromePath: _drop, ...rest } = readSettings();
      void _drop;
      writeSettings(rest);
      return info();
    }),
  );

  ipcMain.handle(
    "app:open-profiles-folder",
    guard(async () => {
      fs.mkdirSync(profilesRoot(), { recursive: true });
      await shell.openPath(profilesRoot());
      return true;
    }),
  );
}
