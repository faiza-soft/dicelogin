// Interface size: Ctrl + / Ctrl − / Ctrl 0 and Settings → "Interface size". The app has no menu (so
// Chromium's own zoom keys are gone); this brings them back and remembers the choice — useful on 4K
// screens at 100% scaling and on small laptops.
import { BrowserWindow, ipcMain, type Input } from "electron";
import { readSettings, writeSettings } from "./appSettings";
import { isTrustedSender } from "./origins";

export const ZOOM_STEPS = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2] as const;

const nearest = (z: number) => ZOOM_STEPS.reduce((best, s) => (Math.abs(s - z) < Math.abs(best - z) ? s : best), 1 as number);

export const currentZoom = () => {
  const z = Number(readSettings().uiZoom);
  return Number.isFinite(z) && z > 0 ? nearest(z) : 1;
};

/** The next step up or down from `z` (stays at the ends) */
export const stepZoom = (z: number, dir: 1 | -1) => {
  const i = ZOOM_STEPS.indexOf(nearest(z) as (typeof ZOOM_STEPS)[number]);
  return ZOOM_STEPS[Math.min(ZOOM_STEPS.length - 1, Math.max(0, i + dir))];
};

/** Which zoom key was pressed, if any */
export const zoomKey = (input: Pick<Input, "type" | "control" | "meta" | "alt" | "key">): 1 | -1 | 0 | null => {
  if (input.type !== "keyDown" || !(input.control || input.meta) || input.alt) return null;
  if (input.key === "=" || input.key === "+") return 1;
  if (input.key === "-" || input.key === "_") return -1;
  if (input.key === "0") return 0;
  return null;
};

const setZoom = (z: number) => {
  const zoom = nearest(z);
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
