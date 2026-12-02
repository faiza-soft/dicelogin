// Desktop login session — refresh token Windows DPAPI (safeStorage) দিয়ে encrypt করে
// userData/session.bin-এ। Access token শুধু renderer-এর memory-তে থাকে।
import { app, ipcMain, safeStorage } from "electron";
import { secureStorageReady } from "./platform";
import fs from "fs";
import path from "path";
import { isTrustedSender } from "./origins";

const file = () => path.join(app.getPath("userData"), "session.bin");

const read = (): string | null => {
  try {
    if (!secureStorageReady(safeStorage) || !fs.existsSync(file())) return null;
    const token = safeStorage.decryptString(fs.readFileSync(file()));
    return token || null;
  } catch {
    return null;
  }
};

export function registerSessionIpc() {
  ipcMain.handle("session:get", (event) => (isTrustedSender(event) ? read() : null));

  ipcMain.handle("session:set", (event, token: unknown) => {
    if (!isTrustedSender(event) || typeof token !== "string" || token.length > 4096) return false;
    if (!secureStorageReady(safeStorage)) return false;
    fs.writeFileSync(file(), safeStorage.encryptString(token), { mode: 0o600 });
    return true;
  });

  ipcMain.handle("session:clear", (event) => {
    if (!isTrustedSender(event)) return false;
    fs.rmSync(file(), { force: true });
    return true;
  });
}
