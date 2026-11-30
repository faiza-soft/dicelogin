// Electron preload (`electron/preload.ts`) যা expose করে — `window.dicelogin`
// সাধারণ browser-এ এটা undefined থাকে।

type IpcResult<T> = { ok: true; data: T } | { ok: false; error: string };

interface DiceLoginSavedLoginApi {
  available: () => Promise<boolean>;
  get: () => Promise<{ email: string; password: string } | null>;
  save: (email: string, password: string) => Promise<boolean>;
  clear: () => Promise<boolean>;
}

interface DiceLoginBrowserApi {
  open: (profile: unknown) => Promise<IpcResult<void>>;
  close: (id: string) => Promise<IpcResult<void>>;
  running: () => Promise<IpcResult<string[]>>;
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
  chooseChrome: () => Promise<DiceLoginAppInfo | null>;
  resetChrome: () => Promise<DiceLoginAppInfo | null>;
  chooseFirefox: () => Promise<DiceLoginAppInfo | null>;
  resetFirefox: () => Promise<DiceLoginAppInfo | null>;
  openProfilesFolder: () => Promise<boolean | null>;
  /** পুরনো (server-এ চলা) browser data এই PC-তে copy — folder dialog খোলে */
  importBrowserData: (ids: string[]) => Promise<DiceLoginImportResult | null>;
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
    app?: DiceLoginAppApi;
    session?: DiceLoginSessionApi;
    update?: DiceLoginUpdateApi;
  };
}
