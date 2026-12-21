// Automation tasks from the app window: run a flow or a script in an open profile, record a flow.
import { app, ipcMain, shell, type IpcMainInvokeEvent } from "electron";
import path from "path";
import { automationOf, runningInfo } from "./launcher";
import { runFlow, type Step } from "./flowRunner";
import { readRobotOptions, runCookieRobot } from "./cookieRobot";
import { FlowRecorder } from "./recorder";
import { cancelScript, registerScriptsIpc, runScript } from "./scriptRunner";
import { isTrustedSender } from "./origins";

const cancelled = new Set<string>();
const recorders = new Map<string, FlowRecorder>();
const screenshotsDir = () => path.join(app.getPath("userData"), "screenshots");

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

const str = (v: unknown, max = 200) => (typeof v === "string" ? v.slice(0, max) : "");
const strMap = (v: unknown): Record<string, string> =>
  v && typeof v === "object"
    ? Object.fromEntries(Object.entries(v as Record<string, unknown>).filter(([, x]) => typeof x === "string").map(([k, x]) => [k.slice(0, 40), String(x).slice(0, 2000)]))
    : {};

export function registerTasksIpc() {
  registerScriptsIpc();

  ipcMain.handle(
    "tasks:run-flow",
    guarded(async (raw) => {
      const r = (raw ?? {}) as Record<string, unknown>;
      const taskId = str(r.taskId, 60);
      const profileId = str(r.profileId, 60);
      const info = runningInfo(profileId);
      if (!info) throw new Error("The profile isn't open.");
      if (info.engine !== "chromium" || !info.cdp) throw new Error("Flows run on DiceCore (Chrome) profiles.");
      if (!Array.isArray(r.steps)) throw new Error("No steps.");
      try {
        return await runFlow(info.cdp, r.steps as Step[], {
          vars: strMap(r.vars),
          screenshotDir: screenshotsDir(),
          label: str(r.label, 80) || profileId,
          isCancelled: () => cancelled.has(taskId),
          keepTab: r.keepTab === true,
        });
      } finally {
        cancelled.delete(taskId);
      }
    }),
  );

  ipcMain.handle(
    "tasks:run-cookies",
    guarded(async (raw) => {
      const r = (raw ?? {}) as Record<string, unknown>;
      const taskId = str(r.taskId, 60);
      const info = runningInfo(str(r.profileId, 60));
      if (!info) throw new Error("The profile isn't open.");
      if (info.engine !== "chromium" || !info.cdp) throw new Error("Cookie Robot works in DiceCore (Chrome) profiles.");
      const options = readRobotOptions(r);
      if (!options.sites.length) throw new Error("No sites to visit.");
      try {
        return await runCookieRobot(info.cdp, { ...options, isCancelled: () => cancelled.has(taskId) });
      } finally {
        cancelled.delete(taskId);
      }
    }),
  );

  ipcMain.handle(
    "tasks:run-script",
    guarded(async (raw) => {
      const r = (raw ?? {}) as Record<string, unknown>;
      const profileId = str(r.profileId, 60);
      const a = automationOf(profileId);
      if (!a) throw new Error("The profile isn't open for automation.");
      const minutes = Math.min(Math.max(Number(r.timeoutMin) || 10, 1), 120);
      return runScript({
        taskId: str(r.taskId, 60),
        name: str(r.scriptName, 100),
        wsEndpoint: a.wsEndpoint,
        protocol: a.protocol,
        profile: { id: profileId, name: str(r.profileName, 120) },
        vars: strMap(r.vars),
        timeoutMs: minutes * 60_000,
      });
    }),
  );

  ipcMain.handle(
    "tasks:cancel",
    guarded((taskId) => {
      const id = str(taskId, 60);
      cancelled.add(id);
      cancelScript(id);
      return true;
    }),
  );

  ipcMain.handle(
    "recorder:start",
    guarded(async (profileId) => {
      const id = str(profileId, 60);
      const info = runningInfo(id);
      if (!info) throw new Error("Open the profile first.");
      if (info.engine !== "chromium" || !info.cdp) throw new Error("Recording works with DiceCore (Chrome) profiles.");
      if (recorders.has(id)) return true;
      const rec = new FlowRecorder(info.cdp);
      await rec.start();
      recorders.set(id, rec);
      return true;
    }),
  );

  ipcMain.handle(
    "recorder:stop",
    guarded(async (profileId) => {
      const id = str(profileId, 60);
      const rec = recorders.get(id);
      recorders.delete(id);
      return rec ? rec.stop() : [];
    }),
  );

  ipcMain.handle(
    "screenshots:open-folder",
    guarded(async () => shell.openPath(screenshotsDir())),
  );
}
