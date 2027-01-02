// Electron preload (`electron/preload.ts`) যা expose করে — `window.dicelogin`
// সাধারণ browser-এ এটা undefined থাকে।

type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string };

interface DiceLoginSavedLoginApi {
  available: () => Promise<boolean>;
  get: () => Promise<{ email: string; password: string } | null>;
  save: (email: string, password: string) => Promise<boolean>;
  clear: () => Promise<boolean>;
}

type DiceLoginCookie = {
  name: string;
  value: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  secure: boolean;
  httpOnly: boolean;
  sameSite?: "Strict" | "Lax" | "None";
  /** Unix seconds; missing = session cookie */
  expires?: number;
};

type DiceLoginEngine = { major: number; version: string; exe: string; sizeMb: number; stealth?: boolean };
type DiceLoginEngineOffer = { major: number; version: string; url: string; stable: boolean };

type DiceLoginEngineKind = "chromium" | "firefox";
type DiceLoginEngineProgress = { engine: DiceLoginEngineKind; major: number; stage: string; percent: number; stealth?: boolean };
type DiceLoginEngineSettings = { useSystemBrowsers: boolean; engineUpdates: "auto" | "ask" | "off"; stealthFox?: boolean; stealthCore?: boolean };

/** A new browser version that waits for the user */
type DiceLoginEngineUpdate = { engine: DiceLoginEngineKind; major: number; version: string; stealth: boolean };
/** The last look for newer engines */
type DiceLoginEngineCheck = { checking: boolean; checkedAt: number | null; failed: boolean; updates: DiceLoginEngineUpdate[] };

interface DiceLoginEnginesApi {
  /** DiceCore at the top level; DiceFox under firefox */
  list: () => Promise<
    IpcResult<{
      installed: DiceLoginEngine[];
      available: DiceLoginEngineOffer[];
      /** DiceCore's stealth engine offered for this computer */
      stealth?: { major: number; version: string } | null;
      firefox?: { installed: DiceLoginEngine[]; available: DiceLoginEngineOffer[]; stealth?: { major: number; version: string } | null };
    }>
  >;
  install: (major: number, engine?: DiceLoginEngineKind) => Promise<IpcResult<DiceLoginEngine>>;
  /** look for newer engines now, and download what the setting allows */
  check?: () => Promise<IpcResult<DiceLoginEngineCheck>>;
  checkStatus?: () => Promise<IpcResult<DiceLoginEngineCheck>>;
  /** download the new versions that wait for the user; false: one of them failed */
  update?: () => Promise<IpcResult<boolean>>;
  onCheck?: (cb: (c: DiceLoginEngineCheck) => void) => () => void;
  /** a stealth engine; DiceFox's when not named (older apps don't have it) */
  installStealth?: (engine?: DiceLoginEngineKind) => Promise<IpcResult<DiceLoginEngine>>;
  remove: (version: string, engine?: DiceLoginEngineKind) => Promise<IpcResult<void>>;
  settings?: () => Promise<DiceLoginEngineSettings | null>;
  setSettings?: (next: Partial<DiceLoginEngineSettings>) => Promise<DiceLoginEngineSettings | null>;
  onProgress: (cb: (p: DiceLoginEngineProgress) => void) => () => void;
}

type DiceLoginFlowResult = { ok: boolean; outputs: Record<string, string>; screenshots: string[]; log: string; error: string | null; stoppedAt?: number };

interface DiceLoginTasksApi {
  runFlow: (r: { taskId: string; profileId: string; steps: unknown[]; vars: Record<string, string>; label: string; keepTab?: boolean }) => Promise<IpcResult<DiceLoginFlowResult>>;
  runCookies?: (r: { taskId: string; profileId: string; sites: string[]; pagesPerSite?: number; minSeconds?: number; maxSeconds?: number }) => Promise<
    IpcResult<{ ok: boolean; visited: number; failed: number; cookiesBefore: number; cookiesAfter: number; log: string; error: string | null }>
  >;
  runScript: (r: {
    taskId: string;
    profileId: string;
    profileName: string;
    scriptName: string;
    vars: Record<string, string>;
    timeoutMin?: number;
  }) => Promise<IpcResult<{ ok: boolean; log: string; result: Record<string, unknown> | null; error: string | null }>>;
  cancel: (taskId: string) => Promise<IpcResult<boolean>>;
  listScripts: () => Promise<IpcResult<{ dir: string; scripts: { name: string; size: number; modifiedAt: string }[] }> | null>;
  openScriptsFolder: () => Promise<string | null>;
  openScreenshotsFolder: () => Promise<IpcResult<string>>;
  recordStart: (profileId: string) => Promise<IpcResult<boolean>>;
  recordStop: (profileId: string) => Promise<IpcResult<unknown[]>>;
}

type DiceLoginSystemMemory = { freeMemory: number; totalMemory: number; cores: number };

interface DiceLoginResourcesApi {
  sample: () => Promise<
    IpcResult<{ profiles: Record<string, { cpu: number | null; memory: number; processes: number }>; system: DiceLoginSystemMemory }>
  >;
  system: () => Promise<IpcResult<DiceLoginSystemMemory>>;
}

interface DiceLoginProxyApi {
  traffic: () => Promise<IpcResult<Record<string, number>>>;
  exitIp: (id: string) => Promise<IpcResult<{ ip: string; countryCode: string; timezone: string } | null>>;
  changeIp: (url: string) => Promise<IpcResult<{ status: number; body: string }>>;
}

type WindowSyncState = { mainId: string; followerIds: string[] } | null;

interface DiceLoginWindowsApi {
  arrange: (layout: "grid" | "cascade", ids?: string[]) => Promise<IpcResult<{ moved: number }>>;
  syncState: () => Promise<IpcResult<WindowSyncState>>;
  /** open DiceFox profiles that can't use the window tools (a Firefox without DiceLogin's script) */
  unsupported: () => Promise<IpcResult<string[]>>;
  startSync: (mainId: string, followerIds: string[]) => Promise<IpcResult<WindowSyncState>>;
  stopSync: () => Promise<IpcResult<void>>;
  onSync: (cb: (e: { state: WindowSyncState; message?: string }) => void) => () => void;
}

interface DiceLoginSyncApi {
  state: (id: string, engine: string) => Promise<IpcResult<{ snapshotId: string | null; dirty: boolean; at: number }>>;
  markDirty: (id: string, engine: string) => Promise<IpcResult<unknown>>;
  restore: (id: string, engine: string, snap: { id: string; sha256: string; url: string }, key: string) => Promise<IpcResult<{ restored: boolean }>>;
  prepare: (id: string, engine: string, key: string) => Promise<IpcResult<{ handle: string; sizeBytes: number; sha256: string }>>;
  upload: (handle: string, url: string) => Promise<IpcResult<void>>;
  discard: (handle: string) => Promise<IpcResult<void>>;
  forget: (ids: string[]) => Promise<IpcResult<string[]>>;
  done: (id: string, engine: string, snapshotId: string) => Promise<IpcResult<unknown>>;
}

interface DiceLoginBrowserApi {
  open: (
    profile: unknown,
    opts?: { automation?: boolean; headless?: boolean },
  ) => Promise<
    IpcResult<{ automation: { wsEndpoint: string; debugPort: number; protocol: "cdp" | "webDriverBiDi" } | null; warnings: string[]; headless?: boolean }>
  >;
  /** Extension center: store থেকে নামিয়ে নাম / version */
  inspectExtension: (engine: "chromium" | "firefox", storeId: string) => Promise<IpcResult<{ name: string; version: string }>>;
  close: (id: string) => Promise<IpcResult<void>>;
  running: () => Promise<IpcResult<string[]>>;
  getCookies: (id: string, engine: string) => Promise<IpcResult<DiceLoginCookie[]>>;
  setCookies: (id: string, engine: string, json: string) => Promise<IpcResult<number>>;
  /** adds to the profile's cookies (same site, path and name: replaced) — older apps don't have it */
  addCookies?: (id: string, engine: string, json: string) => Promise<IpcResult<number>>;
  saveFile: (defaultName: string, content: string) => Promise<IpcResult<{ saved: boolean; path?: string }>>;
  openTextFile: () => Promise<IpcResult<{ name: string; text: string } | null>>;
  openSheetFile: () => Promise<IpcResult<{ name: string; rows: string[][] } | null>>;
  importFromTool?: (o: { tool: "gologin" | "adspower"; token?: string; port?: number; cookies?: boolean }) => Promise<IpcResult<{ name: string; rows: string[][] }>>;
  onImportProgress?: (cb: (text: string) => void) => () => void;
  onStatus: (cb: (e: { id: string; state: "running" | "stopped" }) => void) => () => void;
}

type DiceLoginImportResult =
  | { canceled: true }
  | { error: string; folder?: string }
  | { folder: string; copied: { id: string; mb: number }[]; skipped: { id: string; reason: string }[] };

type DiceLoginUpdateStatus =
  | { state: "disabled"; version: string }
  | { state: "idle"; version: string; checkedAt?: number }
  | { state: "checking"; version: string }
  | { state: "downloading"; version: string; next: string; percent: number }
  | { state: "ready"; version: string; next: string }
  | { state: "error"; version: string; message: string };

interface DiceLoginUpdateApi {
  status: () => Promise<DiceLoginUpdateStatus | null>;
  check: () => Promise<DiceLoginUpdateStatus | null>;
  install: () => Promise<boolean>;
  onStatus: (cb: (status: DiceLoginUpdateStatus) => void) => () => void;
}

type DiceLoginLocalApiInfo = { enabled: boolean; port: number; key: string; running: boolean; error: string | null };

interface DiceLoginLocalApi {
  get: () => Promise<DiceLoginLocalApiInfo | null>;
  set: (patch: { enabled?: boolean; port?: number }) => Promise<DiceLoginLocalApiInfo | null>;
  regenerateKey: () => Promise<DiceLoginLocalApiInfo | null>;
  setReady: (ready: boolean) => void;
  serve: (handler: (op: string, args: Record<string, unknown>) => Promise<unknown>) => () => void;
}

interface DiceLoginAppInfo {
  version: string;
  chromePath: string | null;
  firefoxPath: string | null;
  firefoxIsCustom: boolean;
  chromeIsCustom: boolean;
  profilesDir: string;
}

interface DiceLoginAppApi {
  info: () => Promise<DiceLoginAppInfo | null>;
  /** এই PC-র id ও নাম (profile lock) */
  device: () => Promise<{ id: string; name: string } | null>;
  /** interface size (zoom); Ctrl + / Ctrl − / Ctrl 0 change it too */
  uiZoom?: () => Promise<{ zoom: number; steps: number[] } | null>;
  setUiZoom?: (zoom: number) => Promise<number | null>;
  onUiZoom?: (cb: (zoom: number) => void) => () => void;
  chooseChrome: () => Promise<DiceLoginAppInfo | null>;
  resetChrome: () => Promise<DiceLoginAppInfo | null>;
  chooseFirefox: () => Promise<DiceLoginAppInfo | null>;
  resetFirefox: () => Promise<DiceLoginAppInfo | null>;
  openProfilesFolder: () => Promise<boolean | null>;
  /** পুরনো (server-এ চলা) browser data এই PC-তে copy — folder dialog খোলে */
  importBrowserData: (ids: string[]) => Promise<DiceLoginImportResult | null>;
  /** pick a folder on this computer (null if cancelled) */
  chooseFolder?: (title?: string) => Promise<string | null>;
  /** the main process (file dialogs) follows the app's language */
  setLang?: (lang: string) => Promise<void>;
  /** app problems saved since last time (the list is cleared) */
  takeErrors?: () => Promise<
    IpcResult<{
      reports: { kind: "crash"; message: string; details: Record<string, string | number | boolean | null>; at: string }[];
      appVersion: string;
      os: string;
    }>
  >;
}

interface DiceLoginStorageApi {
  /** bytes of every profile folder here, and how much of it is cache */
  usage: () => Promise<IpcResult<{ total: number; cache: number }>>;
  /** bytes of cache in every profile folder here */
  cache?: () => Promise<IpcResult<number>>;
  /** the drive the profiles are kept on, in bytes */
  disk?: () => Promise<IpcResult<{ free: number; total: number }>>;
  /** these profiles, or null for all on this computer; open ones are skipped */
  clearCache: (ids: string[] | null) => Promise<IpcResult<{ freed: number; skipped: number }>>;
}

interface DiceLoginSessionApi {
  get: () => Promise<string | null>;
  set: (token: string) => Promise<boolean>;
  clear: () => Promise<boolean>;
}

interface Window {
  dicelogin?: {
    savedLogin?: DiceLoginSavedLoginApi;
    browser?: DiceLoginBrowserApi;
    sync?: DiceLoginSyncApi;
    engines?: DiceLoginEnginesApi;
    proxy?: DiceLoginProxyApi;
    windows?: DiceLoginWindowsApi;
    resources?: DiceLoginResourcesApi;
    storage?: DiceLoginStorageApi;
    tasks?: DiceLoginTasksApi;
    app?: DiceLoginAppApi;
    session?: DiceLoginSessionApi;
    update?: DiceLoginUpdateApi;
    localApi?: DiceLoginLocalApi;
  };
}
