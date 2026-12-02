// Auto-update (electron-updater, NSIS)। Update-এর ঠিকানা installer build-এর সময় বসে
// (DICELOGIN_UPDATE_URL → resources/app-update.yml)। না থাকলে update বন্ধ — app স্বাভাবিক চলে।
// নতুন version পেলে নিজে download; তারপর "Restart to update", নইলে app বন্ধের সময় install।
import { app, BrowserWindow, ipcMain } from "electron";
import fs from "fs";
import path from "path";
import { autoUpdater } from "electron-updater";
import { isTrustedSender } from "./origins";

export type UpdateStatus =
  | { state: "disabled"; version: string }
  | { state: "idle"; version: string; checkedAt?: number }
  | { state: "checking"; version: string }
  | { state: "downloading"; version: string; next: string; percent: number }
  | { state: "ready"; version: string; next: string }
  | { state: "error"; version: string; message: string };

const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

let status: UpdateStatus = { state: "disabled", version: app.getVersion() };

const publish = (next: UpdateStatus) => {
  status = next;
  for (const win of BrowserWindow.getAllWindows()) win.webContents.send("update:status", status);
};

/** Installer-এ update-এর ঠিকানা আছে? (dev-এ DICELOGIN_DEV_UPDATE_CONFIG দিয়ে test) */
const configured = () => {
  if (process.env.DICELOGIN_DEV_UPDATE_CONFIG) return true;
  return app.isPackaged && fs.existsSync(path.join(process.resourcesPath, "app-update.yml"));
};

const check = async () => {
  if (status.state === "disabled" || status.state === "downloading" || status.state === "ready") return status;
  try {
    await autoUpdater.checkForUpdates();
  } catch (err) {
    publish({ state: "error", version: app.getVersion(), message: friendly(err) });
  }
  return status;
};

const friendly = (err: unknown) => {
  const msg = (err as Error)?.message ?? String(err);
  if (/ENOTFOUND|ECONNREFUSED|ETIMEDOUT|net::ERR/i.test(msg)) return "Couldn't reach the update server.";
  if (/404/.test(msg)) return "No update information on the server yet.";
  // macOS installs updates only into a signed app
  if (/code signature|not signed|signature/i.test(msg)) return "This copy of DiceLogin isn't signed, so it can't update itself — download the new version from the website.";
  return "Update check failed.";
};

export function registerUpdater() {
  const version = app.getVersion();
  if (!configured()) {
    status = { state: "disabled", version };
  } else {
    status = { state: "idle", version };
    if (process.env.DICELOGIN_DEV_UPDATE_CONFIG) {
      autoUpdater.updateConfigPath = process.env.DICELOGIN_DEV_UPDATE_CONFIG;
      autoUpdater.forceDevUpdateConfig = true;
    }
    autoUpdater.autoDownload = true;
    autoUpdater.autoInstallOnAppQuit = true;
    autoUpdater.allowDowngrade = false;
    autoUpdater.logger = null;

    autoUpdater.on("checking-for-update", () => publish({ state: "checking", version }));
    autoUpdater.on("update-not-available", () => publish({ state: "idle", version, checkedAt: Date.now() }));
    autoUpdater.on("update-available", (info) => publish({ state: "downloading", version, next: info.version, percent: 0 }));
    autoUpdater.on("download-progress", (p) => {
      if (status.state === "downloading") publish({ ...status, percent: Math.round(p.percent) });
    });
    autoUpdater.on("update-downloaded", (info) => publish({ state: "ready", version, next: info.version }));
    autoUpdater.on("error", (err) => publish({ state: "error", version, message: friendly(err) }));

    // শুরুর একটু পরে (app আগে খুলুক), তারপর প্রতি ৬ ঘণ্টা
    setTimeout(() => void check(), 15_000);
    setInterval(() => void check(), CHECK_EVERY_MS);
  }

  ipcMain.handle("update:status", (event) => (isTrustedSender(event) ? status : null));
  ipcMain.handle("update:check", async (event) => (isTrustedSender(event) ? check() : null));
  ipcMain.handle("update:install", (event) => {
    if (!isTrustedSender(event) || status.state !== "ready") return false;
    // before-quit চালু browser-গুলো বন্ধ করে; তারপর installer চলে ও app আবার খোলে
    setImmediate(() => autoUpdater.quitAndInstall(false, true));
    return true;
  });
}
