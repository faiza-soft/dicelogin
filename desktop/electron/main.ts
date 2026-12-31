import { app, BrowserWindow, Menu, dialog, nativeTheme, shell } from "electron";
import path from "path";
import { registerSavedLoginIpc } from "./savedLogin";
import { removeQuickLeftovers } from "./profileClean";
import { profilesRoot } from "./appSettings";
import { isProfileRunning, runningPrograms, registerLauncherIpc } from "./launcher";
import { registerImportIpc } from "./importData";
import { registerCookieIpc } from "./profileCookies";
import { registerSyncIpc } from "./sync";
import { registerEnginesIpc, setOpenPrograms } from "./engines";
import { startEngineUpkeep } from "./browsers";
import { registerProxyIpc } from "./proxyIpc";
import { registerWindowIpc } from "./windowIpc";
import { registerToolImport } from "./toolImport";
import { registerResourcesIpc } from "./resources";
import { registerStorageIpc } from "./storage";
import { registerTasksIpc } from "./tasksIpc";
import { registerErrorLog } from "./errorLog";
import { registerUpdater } from "./updater";
import { registerLocalApi } from "./localApi";
import { registerSettingsIpc } from "./appSettings";
import { attachZoom, registerZoomIpc } from "./zoom";
import { registerSessionIpc } from "./session";
import { DEV_ORIGIN } from "./origins";
import { PROD_ORIGIN, startStaticServer } from "./staticServer";

// Dev: `next dev` (localhost:8000)। Packaged app — বা DICELOGIN_PROD=1 দিয়ে local test — নিজের static server।
const useDevServer = !app.isPackaged && process.env.DICELOGIN_PROD !== "1";

/** Next static export (out/) কোথায় — installer-এ resources/renderer */
const rendererRoot = () =>
  app.isPackaged ? path.join(process.resourcesPath, "renderer") : path.join(__dirname, "../../out");

let mainWindow: BrowserWindow | null = null;

app.setName("DiceLogin");
registerErrorLog();

function createWindow() {
  mainWindow = new BrowserWindow({
    title: "DiceLogin",
    // Electron-এর default "File Edit View Window" menu দেখাবে না (dev-এ Alt চাপলে আসে)
    autoHideMenuBar: true,
    width: 1300,
    height: 800,
    minWidth: 1000,
    minHeight: 600,
    // dist/electron/main.js থেকে electron/assets/icon.png
    icon: path.join(__dirname, "../../electron/assets/icon.png"),
    // page load হওয়ার আগে সাদা ঝলক এড়াতে — globals.css-এর --background
    backgroundColor: nativeTheme.shouldUseDarkColors ? "#0b0b0e" : "#f6f6f7",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js")
    }
  });

  // Production-এ menu পুরোপুরি বাদ; dev-এ রাখা হয় যাতে Ctrl+R / DevTools shortcut কাজ করে
  if (!useDevServer) Menu.setApplicationMenu(null);

  // links that open a new window (billing, downloads, help) go to the user's own browser, never an app window
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) void shell.openExternal(url);
    return { action: "deny" };
  });

  attachZoom(mainWindow);

  mainWindow.loadURL(useDevServer ? DEV_ORIGIN : `${PROD_ORIGIN}/`);

  mainWindow.on("closed", () => {
    mainWindow = null;
  });
}

app.whenReady().then(async () => {
  registerSavedLoginIpc();
  registerLauncherIpc();
  registerSettingsIpc();
  registerZoomIpc();
  registerSessionIpc();
  registerImportIpc(isProfileRunning);
  registerCookieIpc();
  registerSyncIpc();
  registerEnginesIpc(path.join(app.getPath("userData"), "engines"));
  // DiceCore (and DiceFox once used) downloaded and kept up to date in the background
  setOpenPrograms(runningPrograms);
  startEngineUpkeep();
  registerProxyIpc();
  registerWindowIpc();
  registerToolImport();
  registerResourcesIpc();
  registerStorageIpc();
  registerTasksIpc();
  registerUpdater();
  registerLocalApi();
  if (!useDevServer) {
    try {
      await startStaticServer(rendererRoot());
    } catch (err) {
      dialog.showErrorBox(
        "DiceLogin could not start",
        `Port 17800 is in use or the app files are missing.

${(err as Error).message}`,
      );
      app.quit();
      return;
    }
  }
  // after the port check above: a second DiceLogin must not delete what the first one has open
  removeQuickLeftovers(profilesRoot());
  createWindow();
});

// macOS support
app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

if (!app) {
  throw new Error("Electron not loaded properly");
}