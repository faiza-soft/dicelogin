// "Remember me" — email ও password Windows DPAPI (Electron safeStorage) দিয়ে encrypt করে
// userData/saved-login.bin-এ রাখা হয়। শুধু এই Windows user-ই decrypt করতে পারে।
import { app, ipcMain, safeStorage } from "electron";
import { secureStorageReady } from "./platform";
import { isTrustedSender } from "./origins";
import fs from "fs";
import path from "path";

type SavedLogin = { email: string; password: string };

const file = () => path.join(app.getPath("userData"), "saved-login.bin");

const read = (): SavedLogin | null => {
  try {
    if (!secureStorageReady(safeStorage) || !fs.existsSync(file())) return null;
    const data = JSON.parse(safeStorage.decryptString(fs.readFileSync(file())));
    if (typeof data?.email !== "string" || typeof data?.password !== "string") return null;
    return { email: data.email, password: data.password };
  } catch {
    return null; // নষ্ট বা অন্য user-এর ফাইল — কিছু নেই ধরে নেওয়া
  }
};

export function registerSavedLoginIpc() {
  ipcMain.handle("saved-login:available", (event) => isTrustedSender(event) && secureStorageReady(safeStorage));

  ipcMain.handle("saved-login:get", (event) => (isTrustedSender(event) ? read() : null));

  ipcMain.handle("saved-login:save", (event, payload: unknown) => {
    if (!isTrustedSender(event) || !secureStorageReady(safeStorage)) return false;
    const p = payload as Partial<SavedLogin> | null;
    if (
      typeof p?.email !== "string" ||
      typeof p?.password !== "string" ||
      p.email.length > 254 ||
      p.password.length > 256
    ) {
      return false;
    }
    const encrypted = safeStorage.encryptString(JSON.stringify({ email: p.email, password: p.password }));
    fs.writeFileSync(file(), encrypted, { mode: 0o600 });
    return true;
  });

  ipcMain.handle("saved-login:clear", (event) => {
    if (!isTrustedSender(event)) return false;
    try {
      fs.rmSync(file(), { force: true });
    } catch {
      /* ignore */
    }
    return true;
  });
}
