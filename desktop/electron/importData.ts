// পুরনো browser data আনা — আগে browser backend server-এ চলত (BROWSER_PROFILES_DIR/<profileId>),
// এখন এই PC-তে (userData/profiles/<profileId>)। User folder বাছে; শুধু নিজের profile-এর folder
// copy হয় (move নয় — মূল data অক্ষত থাকে)। আগে থেকে data থাকলে বা browser চালু থাকলে বাদ।
import { BrowserWindow, dialog, ipcMain, type IpcMainInvokeEvent } from "electron";
import fs from "fs";
import path from "path";
import { isTrustedSender } from "./origins";
import { profilesRoot } from "./appSettings";
import { mt } from "./i18n";

// Cache / crash report / lock — copy করার দরকার নেই, Chrome নিজে আবার বানায়
const SKIP = new Set(
  [
    "Cache",
    "Code Cache",
    "GPUCache",
    "ShaderCache",
    "GrShaderCache",
    "GPUPersistentCache",
    "DawnGraphiteCache",
    "DawnWebGPUCache",
    "Crashpad",
    "BrowserMetrics",
    "BrowserMetrics-spare.pma",
    "CrashpadMetrics-active.pma",
    "CrashpadMetrics.pma",
    "lockfile",
    "start_page.html",
    "phone_frame",
  ].map((s) => s.toLowerCase()),
);

const ID_RE = /^[a-z0-9]{10,40}$/i;

export type ImportReport = {
  folder: string;
  copied: { id: string; mb: number }[];
  skipped: { id: string; reason: string }[];
};

const isChromeDataDir = (dir: string) =>
  fs.existsSync(path.join(dir, "Local State")) || fs.existsSync(path.join(dir, "Default"));

const hasData = (dir: string) => {
  try {
    return fs.readdirSync(dir).some((f) => f !== "start_page.html");
  } catch {
    return false;
  }
};

const sizeOf = async (dir: string): Promise<number> => {
  let total = 0;
  for (const entry of await fs.promises.readdir(dir, { withFileTypes: true })) {
    const p = path.join(dir, entry.name);
    if (entry.isDirectory()) total += await sizeOf(p);
    else if (entry.isFile()) total += (await fs.promises.stat(p)).size;
  }
  return total;
};

const importFrom = async (folder: string, ids: string[], isRunning: (id: string) => boolean): Promise<ImportReport> => {
  const report: ImportReport = { folder, copied: [], skipped: [] };
  const root = profilesRoot();
  fs.mkdirSync(root, { recursive: true });

  for (const id of ids) {
    const src = path.join(folder, id);
    if (!fs.existsSync(src) || !fs.statSync(src).isDirectory()) continue; // এই folder-এ নেই
    if (!isChromeDataDir(src)) {
      report.skipped.push({ id, reason: "Not browser data" });
      continue;
    }
    if (isRunning(id)) {
      report.skipped.push({ id, reason: "Browser is open — close it first" });
      continue;
    }
    const dest = path.join(root, id);
    if (hasData(dest)) {
      report.skipped.push({ id, reason: "Already has browser data on this computer" });
      continue;
    }
    // অর্ধেক copy যেন থেকে না যায় — আগে temp folder-এ, শেষে নাম বদল
    const tmp = path.join(root, `.${id}.importing`);
    try {
      await fs.promises.rm(tmp, { recursive: true, force: true });
      await fs.promises.cp(src, tmp, {
        recursive: true,
        errorOnExist: false,
        filter: (from) => !SKIP.has(path.basename(from).toLowerCase()),
      });
      await fs.promises.rm(dest, { recursive: true, force: true }); // শুধু start_page.html থাকতে পারে
      await fs.promises.rename(tmp, dest);
      report.copied.push({ id, mb: Math.round((await sizeOf(dest)) / 1024 / 1024) });
    } catch (err) {
      await fs.promises.rm(tmp, { recursive: true, force: true }).catch(() => undefined);
      const code = (err as NodeJS.ErrnoException).code;
      report.skipped.push({
        id,
        reason: code === "EBUSY" || code === "EPERM" ? "Files are in use — close that browser and try again" : "Copy failed",
      });
    }
  }
  return report;
};

export function registerImportIpc(isRunning: (id: string) => boolean) {
  ipcMain.handle("app:import-browser-data", async (event: IpcMainInvokeEvent, rawIds: unknown) => {
    if (!isTrustedSender(event)) return null;
    const ids = Array.isArray(rawIds) ? rawIds.filter((x): x is string => typeof x === "string" && ID_RE.test(x)).slice(0, 5000) : [];
    if (!ids.length) return { error: mt("You have no profiles to import data for.") };

    const win = BrowserWindow.fromWebContents(event.sender) ?? undefined;
    const result = await dialog.showOpenDialog(win!, {
      title: mt("Choose the folder with the old browser data"),
      buttonLabel: mt("Import from this folder"),
      properties: ["openDirectory"],
    });
    const folder = result.filePaths[0];
    if (result.canceled || !folder) return { canceled: true };

    // ভুল করে একটা profile-এর নিজের folder বাছলে তার parent ধরা
    const base = ids.includes(path.basename(folder)) && isChromeDataDir(folder) ? path.dirname(folder) : folder;
    const report = await importFrom(base, ids, isRunning);
    if (!report.copied.length && !report.skipped.length) {
      return { error: "No browser data for your profiles was found in that folder.", folder: base };
    }
    return report;
  });
}
