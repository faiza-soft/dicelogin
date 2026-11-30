// electron/preload.ts
// Renderer-এ শুধু নির্দিষ্ট, সংকীর্ণ API expose করা হয় — generic send/on নয়।
import { contextBridge, ipcRenderer } from "electron";

contextBridge.exposeInMainWorld("dicelogin", {
  savedLogin: {
    available: (): Promise<boolean> => ipcRenderer.invoke("saved-login:available"),
    get: (): Promise<{ email: string; password: string } | null> => ipcRenderer.invoke("saved-login:get"),
    save: (email: string, password: string): Promise<boolean> =>
      ipcRenderer.invoke("saved-login:save", { email, password }),
    clear: (): Promise<boolean> => ipcRenderer.invoke("saved-login:clear"),
  },
  // Desktop login: refresh token OS-encrypted (Bearer auth)
  session: {
    get: (): Promise<string | null> => ipcRenderer.invoke("session:get"),
    set: (token: string): Promise<boolean> => ipcRenderer.invoke("session:set", token),
    clear: (): Promise<boolean> => ipcRenderer.invoke("session:clear"),
  },
  // Auto-update — অবস্থা, এখনই খোঁজা, restart করে install
  update: {
    status: () => ipcRenderer.invoke("update:status"),
    check: () => ipcRenderer.invoke("update:check"),
    install: () => ipcRenderer.invoke("update:install"),
    onStatus: (cb: (status: unknown) => void) => {
      const listener = (_e: unknown, status: unknown) => cb(status);
      ipcRenderer.on("update:status", listener);
      return () => ipcRenderer.removeListener("update:status", listener);
    },
  },

  // Settings page — app info, Chrome বাছাই, profile data folder
  app: {
    info: () => ipcRenderer.invoke("app:info"),
    device: () => ipcRenderer.invoke("app:device"),
    chooseChrome: () => ipcRenderer.invoke("app:choose-chrome"),
    resetChrome: () => ipcRenderer.invoke("app:reset-chrome"),
    chooseFirefox: () => ipcRenderer.invoke("app:choose-firefox"),
    resetFirefox: () => ipcRenderer.invoke("app:reset-firefox"),
    openProfilesFolder: () => ipcRenderer.invoke("app:open-profiles-folder"),
    importBrowserData: (ids: string[]) => ipcRenderer.invoke("app:import-browser-data", ids),
  },
  // Profile browser এই PC-তে চালানো (main process launcher)
  browser: {
    open: (profile: unknown) => ipcRenderer.invoke("browser:open", profile),
    close: (id: string) => ipcRenderer.invoke("browser:close", id),
    running: () => ipcRenderer.invoke("browser:running"),
    /** running/stopped event; unsubscribe function ফেরত দেয় */
    onStatus: (cb: (e: { id: string; state: "running" | "stopped" }) => void) => {
      const listener = (_: unknown, e: { id: string; state: "running" | "stopped" }) => cb(e);
      ipcRenderer.on("browser:status", listener);
      return () => ipcRenderer.removeListener("browser:status", listener);
    },
  },
});
