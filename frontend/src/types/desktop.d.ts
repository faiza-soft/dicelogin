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

interface Window {
  dicelogin?: {
    savedLogin?: DiceLoginSavedLoginApi;
    browser?: DiceLoginBrowserApi;
  };
}
