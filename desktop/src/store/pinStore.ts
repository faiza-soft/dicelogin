import { create } from "zustand";
import { tr } from "@/i18n/t";

// Profile PIN: the server answers 423 PIN_REQUIRED for a profile with a PIN. The app asks for the PIN
// (PinPromptDialog), gets an unlock token for that profile and sends it with later requests
// (X-Profile-Unlock). Tokens live only in memory and expire on the server after 8 hours.

type Prompt = { profileId: string; name: string; resolve: (token: string) => void; reject: (err: Error) => void };

type PinStore = {
  prompt: Prompt | null;
  /** profileId → unlock token */
  tokens: Record<string, { token: string; until: number }>;
};

const TOKEN_MS = 8 * 60 * 60 * 1000 - 60_000;

export const usePinStore = create<PinStore>(() => ({ prompt: null, tokens: {} }));

export class PinCancelled extends Error {
  constructor() {
    super(tr("The profile wasn't opened — its PIN wasn't entered."));
  }
}

/** All unlock tokens still valid — for the X-Profile-Unlock header */
export const unlockHeader = () => {
  const now = Date.now();
  return Object.values(usePinStore.getState().tokens)
    .filter((t) => t.until > now)
    .map((t) => t.token)
    .join(",");
};

export const rememberUnlock = (profileId: string, token: string) =>
  usePinStore.setState((s) => ({ tokens: { ...s.tokens, [profileId]: { token, until: Date.now() + TOKEN_MS } } }));

export const forgetUnlock = (profileId: string) =>
  usePinStore.setState((s) => {
    const next = { ...s.tokens };
    delete next[profileId];
    return { tokens: next };
  });

export const isUnlocked = (profileId: string) => (usePinStore.getState().tokens[profileId]?.until ?? 0) > Date.now();

// one prompt at a time; others wait their turn
let chain: Promise<unknown> = Promise.resolve();

/** Ask for a profile's PIN (the dialog verifies it); resolves when unlocked, rejects with PinCancelled */
export const askPin = (profileId: string, name = "") => {
  const run = () =>
    isUnlocked(profileId)
      ? Promise.resolve(usePinStore.getState().tokens[profileId].token)
      : new Promise<string>((resolve, reject) => usePinStore.setState({ prompt: { profileId, name, resolve, reject } }));
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
};
