// App problems kept on this computer until the app window picks them up. The window sends them to
// DiceLogin only if "Send error reports" is on in Settings; otherwise they are dropped.
// Nothing about profiles, pages or cookies is written here — only what broke and the versions.
import { app, ipcMain } from "electron";
import fs from "fs";
import os from "os";
import path from "path";
import { isTrustedSender } from "./origins";

export type AppErrorReport = { kind: "crash"; message: string; details: Record<string, string | number | boolean | null>; at: string };

const MAX = 50;
const file = () => path.join(app.getPath("userData"), "error-reports.json");

const read = (): AppErrorReport[] => {
  try {
    const list = JSON.parse(fs.readFileSync(file(), "utf8"));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
};

export const recordAppError = (message: string, details: AppErrorReport["details"] = {}) => {
  try {
    const list = [...read(), { kind: "crash" as const, message: message.slice(0, 2000), details, at: new Date().toISOString() }].slice(-MAX);
    fs.writeFileSync(file(), JSON.stringify(list));
  } catch {
    /* can't write — nothing else to do */
  }
};

/** Windows 11 / 10 from the build number */
export const osLabel = () => {
  if (process.platform !== "win32") return `${process.platform} ${os.release()}`;
  const build = Number(os.release().split(".")[2] ?? 0);
  return `${build >= 22000 ? "Windows 11" : "Windows 10"} (${os.release()})`;
};

export function registerErrorLog() {
  app.on("render-process-gone", (_e, _wc, d) => {
    if (d.reason !== "clean-exit") recordAppError(`The app window stopped (${d.reason})`, { exitCode: d.exitCode, process: "renderer" });
  });
  app.on("child-process-gone", (_e, d) => {
    if (d.reason !== "clean-exit") recordAppError(`A ${d.type} process stopped (${d.reason})`, { exitCode: d.exitCode, process: d.type, name: d.name ?? null });
  });
  process.on("uncaughtException", (err) => {
    recordAppError(`App error: ${err.message}`, { process: "main", stack: (err.stack ?? "").split("\n").slice(0, 6).join("\n") });
    console.error(err);
  });
  process.on("unhandledRejection", (reason) => {
    const err = reason instanceof Error ? reason : new Error(String(reason));
    recordAppError(`App error: ${err.message}`, { process: "main", stack: (err.stack ?? "").split("\n").slice(0, 6).join("\n") });
  });

  // the window takes the saved reports (and the list is cleared)
  ipcMain.handle("app:take-errors", (event) => {
    if (!isTrustedSender(event)) return { ok: false, error: "Not allowed." };
    const list = read();
    try {
      fs.rmSync(file(), { force: true });
    } catch {
      /* ignore */
    }
    return { ok: true, data: { reports: list, appVersion: app.getVersion(), os: osLabel() } };
  });
}
