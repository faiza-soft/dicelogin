// Interface size: Ctrl + / Ctrl − / Ctrl 0 and Settings → "Interface size". The app has no menu (so
// Chromium's own zoom keys are gone); this brings them back and remembers the choice — useful on 4K
// screens at 100% scaling and on small laptops.
import { BrowserWindow, ipcMain } from "electron";
import { readSettings, writeSettings } from "./appSettings";
import { isTrustedSender } from "./origins";
import { nearestZoom, stepZoom, ZOOM_STEPS, zoomKey } from "./zoomSteps";

export const currentZoom = () => {
  const z = Number(readSettings().uiZoom);
  return Number.isFinite(z) && z > 0 ? nearestZoom(z) : 1;
};

const setZoom = (z: number) => {
  const zoom = nearestZoom(z);
  writeSettings({ ...readSettings(), uiZoom: zoom });
  for (const w of BrowserWindow.getAllWindows()) {
    w.webContents.setZoomFactor(zoom);
    w.webContents.send("app:ui-zoom", zoom);
  }
  return zoom;
};

/** Keep a window at the chosen size and give it the zoom keys */
export const attachZoom = (win: BrowserWindow) => {
  win.webContents.on("did-finish-load", () => win.webContents.setZoomFactor(currentZoom()));
  win.webContents.on("before-input-event", (event, input) => {
    const dir = zoomKey(input);
    if (dir === null) return;
    event.preventDefault();
    setZoom(dir === 0 ? 1 : stepZoom(currentZoom(), dir));
  });
};

export const registerZoomIpc = () => {
  ipcMain.handle("app:get-ui-zoom", (event) => (isTrustedSender(event) ? { zoom: currentZoom(), steps: [...ZOOM_STEPS] } : null));
  ipcMain.handle("app:set-ui-zoom", (event, z: unknown) => (isTrustedSender(event) && typeof z === "number" ? setZoom(z) : null));
};
