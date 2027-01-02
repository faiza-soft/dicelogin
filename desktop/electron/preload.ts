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
  // Local API — Settings, আর app window যে কাজগুলো করে (profile list, profile খোলা)
  localApi: {
    get: () => ipcRenderer.invoke("local-api:get"),
    set: (patch: { enabled?: boolean; port?: number }) => ipcRenderer.invoke("local-api:set", patch),
    regenerateKey: () => ipcRenderer.invoke("local-api:regenerate"),
    /** এই window কাজ নিতে প্রস্তুত (login করা) কি না */
    setReady: (ready: boolean) => ipcRenderer.send("local-api:ready", ready),
    /** Main-এর অনুরোধ → handler → উত্তর */
    serve: (handler: (op: string, args: Record<string, unknown>) => Promise<unknown>) => {
      const listener = async (_e: unknown, req: { id: string; op: string; args: Record<string, unknown> }) => {
        try {
          const data = (await handler(req.op, req.args)) as { __error?: { status: number; code: string; message: string } } | undefined;
          if (data && typeof data === "object" && data.__error) {
            const e = data.__error;
            ipcRenderer.send("local-api:reply", req.id, { ok: false, status: e.status, code: e.code, error: e.message });
          } else {
            ipcRenderer.send("local-api:reply", req.id, { ok: true, data });
          }
        } catch (err) {
          const e = err as { status?: number; code?: string; message?: string };
          ipcRenderer.send("local-api:reply", req.id, { ok: false, status: e.status, code: e.code, error: e.message });
        }
      };
      ipcRenderer.on("local-api:request", listener);
      return () => ipcRenderer.removeListener("local-api:request", listener);
    },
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
    uiZoom: () => ipcRenderer.invoke("app:get-ui-zoom"),
    setUiZoom: (zoom: number) => ipcRenderer.invoke("app:set-ui-zoom", zoom),
    onUiZoom: (cb: (zoom: number) => void) => {
      const listener = (_e: unknown, zoom: number) => cb(zoom);
      ipcRenderer.on("app:ui-zoom", listener);
      return () => ipcRenderer.removeListener("app:ui-zoom", listener);
    },
    chooseChrome: () => ipcRenderer.invoke("app:choose-chrome"),
    resetChrome: () => ipcRenderer.invoke("app:reset-chrome"),
    chooseFirefox: () => ipcRenderer.invoke("app:choose-firefox"),
    resetFirefox: () => ipcRenderer.invoke("app:reset-firefox"),
    openProfilesFolder: () => ipcRenderer.invoke("app:open-profiles-folder"),
    importBrowserData: (ids: string[]) => ipcRenderer.invoke("app:import-browser-data", ids),
    takeErrors: () => ipcRenderer.invoke("app:take-errors"),
    chooseFolder: (title?: string) => ipcRenderer.invoke("app:choose-folder", title),
    setLang: (lang: string) => ipcRenderer.invoke("app:set-lang", lang),
  },
  // Automation tasks: flows, scripts, recorder
  tasks: {
    runFlow: (r: unknown) => ipcRenderer.invoke("tasks:run-flow", r),
    runCookies: (r: unknown) => ipcRenderer.invoke("tasks:run-cookies", r),
    runScript: (r: unknown) => ipcRenderer.invoke("tasks:run-script", r),
    cancel: (taskId: string) => ipcRenderer.invoke("tasks:cancel", taskId),
    listScripts: () => ipcRenderer.invoke("scripts:list"),
    openScriptsFolder: () => ipcRenderer.invoke("scripts:open-folder"),
    openScreenshotsFolder: () => ipcRenderer.invoke("screenshots:open-folder"),
    recordStart: (profileId: string) => ipcRenderer.invoke("recorder:start", profileId),
    recordStop: (profileId: string) => ipcRenderer.invoke("recorder:stop", profileId),
  },
  // CPU / memory of open profiles
  resources: {
    sample: () => ipcRenderer.invoke("resources:sample"),
    system: () => ipcRenderer.invoke("resources:system"),
  },
  // Profile browser এই PC-তে চালানো (main process launcher)
  browser: {
    open: (profile: unknown, opts?: { automation?: boolean; headless?: boolean }) => ipcRenderer.invoke("browser:open", profile, opts),
    close: (id: string) => ipcRenderer.invoke("browser:close", id),
    running: () => ipcRenderer.invoke("browser:running"),
    inspectExtension: (engine: "chromium" | "firefox", storeId: string) => ipcRenderer.invoke("extensions:inspect", engine, storeId),
    /** Cookie export / editor (works with the profile open or closed) */
    getCookies: (id: string, engine: string) => ipcRenderer.invoke("cookies:get", id, engine),
    setCookies: (id: string, engine: string, json: string) => ipcRenderer.invoke("cookies:set", id, engine, json),
    addCookies: (id: string, engine: string, json: string) => ipcRenderer.invoke("cookies:add", id, engine, json),
    saveFile: (defaultName: string, content: string) => ipcRenderer.invoke("cookies:save-file", defaultName, content),
    openTextFile: () => ipcRenderer.invoke("files:open-text"),
    /** a CSV / TSV / TXT or Excel file from another tool → its rows */
    openSheetFile: () => ipcRenderer.invoke("files:open-sheet"),
    // profiles straight from GoLogin (API token) or AdsPower (running on this computer), as sheet rows
    importFromTool: (o: { tool: "gologin" | "adspower"; token?: string; port?: number; cookies?: boolean }) => ipcRenderer.invoke("import:from-tool", o),
    onImportProgress: (cb: (text: string) => void) => {
      const listener = (_e: unknown, text: unknown) => cb(String(text));
      ipcRenderer.on("import:progress", listener);
      return () => ipcRenderer.removeListener("import:progress", listener);
    },
    /** running / stopped events; returns an unsubscribe function */
    onStatus: (cb: (e: { id: string; state: "running" | "stopped" }) => void) => {
      const listener = (_: unknown, e: { id: string; state: "running" | "stopped" }) => cb(e);
      ipcRenderer.on("browser:status", listener);
      return () => ipcRenderer.removeListener("browser:status", listener);
    },
  },
  // Proxies of open profiles
  proxy: {
    traffic: () => ipcRenderer.invoke("proxy:traffic"),
    exitIp: (id: string) => ipcRenderer.invoke("proxy:exit-ip", id),
    changeIp: (url: string) => ipcRenderer.invoke("proxy:change-ip", url),
  },
  // Open DiceCore and DiceFox windows: arrange them, and repeat one window's actions in the others
  windows: {
    arrange: (layout: "grid" | "cascade", ids?: string[]) => ipcRenderer.invoke("windows:arrange", layout, ids ?? []),
    syncState: () => ipcRenderer.invoke("windows:sync-state"),
    unsupported: () => ipcRenderer.invoke("windows:unsupported"),
    startSync: (mainId: string, followerIds: string[]) => ipcRenderer.invoke("windows:sync-start", mainId, followerIds),
    stopSync: () => ipcRenderer.invoke("windows:sync-stop"),
    onSync: (cb: (e: { state: { mainId: string; followerIds: string[] } | null; message?: string }) => void) => {
      const listener = (_: unknown, e: { state: { mainId: string; followerIds: string[] } | null; message?: string }) => cb(e);
      ipcRenderer.on("windows:sync", listener);
      return () => ipcRenderer.removeListener("windows:sync", listener);
    },
  },
  // The space profiles take on this computer, and emptying their cache
  storage: {
    usage: () => ipcRenderer.invoke("storage:usage"),
    cache: () => ipcRenderer.invoke("storage:cache"),
    disk: () => ipcRenderer.invoke("storage:disk"),
    clearCache: (ids: string[] | null) => ipcRenderer.invoke("storage:clear-cache", ids),
  },
  // Browser engines DiceLogin downloads itself: DiceCore (Chrome for Testing) and DiceFox (Firefox)
  engines: {
    list: () => ipcRenderer.invoke("engines:list"),
    install: (major: number, engine: "chromium" | "firefox" = "chromium") => ipcRenderer.invoke("engines:install", major, engine),
    remove: (version: string, engine: "chromium" | "firefox" = "chromium") => ipcRenderer.invoke("engines:remove", version, engine),
    check: () => ipcRenderer.invoke("engines:check"),
    checkStatus: () => ipcRenderer.invoke("engines:check-status"),
    update: () => ipcRenderer.invoke("engines:update"),
    onCheck: (cb: (c: unknown) => void) => {
      const listener = (_: unknown, c: unknown) => cb(c);
      ipcRenderer.on("engines:check", listener);
      return () => ipcRenderer.removeListener("engines:check", listener);
    },
    installStealth: (engine?: "chromium" | "firefox") => ipcRenderer.invoke("engines:install-stealth", engine),
    settings: () => ipcRenderer.invoke("app:engine-settings"),
    setSettings: (next: { useSystemBrowsers?: boolean; engineUpdates?: "auto" | "ask" | "off"; stealthFox?: boolean; stealthCore?: boolean }) => ipcRenderer.invoke("app:set-engine-settings", next),
    onProgress: (cb: (p: { engine: "chromium" | "firefox"; major: number; stage: string; percent: number }) => void) => {
      const listener = (_: unknown, p: { engine: "chromium" | "firefox"; major: number; stage: string; percent: number }) => cb(p);
      ipcRenderer.on("engines:progress", listener);
      return () => ipcRenderer.removeListener("engines:progress", listener);
    },
  },
  // Cloud sync — file work on this computer; the renderer talks to the backend
  sync: {
    state: (id: string, engine: string) => ipcRenderer.invoke("sync:state", id, engine),
    markDirty: (id: string, engine: string) => ipcRenderer.invoke("sync:mark-dirty", id, engine),
    restore: (id: string, engine: string, snap: { id: string; sha256: string; url: string }, key: string) =>
      ipcRenderer.invoke("sync:restore", id, engine, snap, key),
    prepare: (id: string, engine: string, key: string) => ipcRenderer.invoke("sync:prepare", id, engine, key),
    upload: (handle: string, url: string) => ipcRenderer.invoke("sync:upload", handle, url),
    discard: (handle: string) => ipcRenderer.invoke("sync:discard", handle),
    /** profiles moved to another account: delete their browser data on this computer */
    forget: (ids: string[]) => ipcRenderer.invoke("sync:forget", ids),
    done: (id: string, engine: string, snapshotId: string) => ipcRenderer.invoke("sync:done", id, engine, snapshotId),
  },
});
