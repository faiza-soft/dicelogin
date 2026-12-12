import { create } from "zustand";
import { listTransfers, type TransferLists } from "@/services/transfer.service";

// Profile transfers: the lists, the badge (offers waiting for me) and the profiles that can't be opened
// while they wait to move. Refreshed every minute while the dashboard is open.

const EMPTY: TransferLists = { incoming: [], outgoing: [], waiting: 0, inTransfer: [], movedAway: [] };
const FORGOTTEN_KEY = "dicelogin.transfers.forgotten";

const forgotten = (): Set<string> => {
  try {
    return new Set(JSON.parse(localStorage.getItem(FORGOTTEN_KEY) || "[]") as string[]);
  } catch {
    return new Set();
  }
};

/** Profiles that moved to another account: delete their browser data on this computer, once */
const forgetMovedAway = async (ids: string[]) => {
  const done = forgotten();
  const todo = ids.filter((id) => !done.has(id));
  const api = typeof window !== "undefined" ? window.dicelogin?.sync : undefined;
  if (!todo.length || !api?.forget) return;
  const res = await api.forget(todo);
  if (!res.ok) return;
  for (const id of res.data) done.add(id);
  try {
    localStorage.setItem(FORGOTTEN_KEY, JSON.stringify([...done].slice(-2000)));
  } catch {
    /* storage full */
  }
};

type TransferStore = TransferLists & {
  loaded: boolean;
  refresh: () => Promise<TransferLists | null>;
};

export const useTransfers = create<TransferStore>((set) => ({
  ...EMPTY,
  loaded: false,
  refresh: async () => {
    try {
      const lists = await listTransfers();
      set({ ...lists, loaded: true });
      void forgetMovedAway(lists.movedAway).catch(() => undefined);
      return lists;
    } catch {
      return null;
    }
  },
}));

let timer: ReturnType<typeof setInterval> | null = null;

/** Dashboard layout: keep the lists fresh (every minute, and when the window comes back) */
export const startTransferPolling = () => {
  if (timer) return () => undefined;
  const tick = () => void useTransfers.getState().refresh();
  tick();
  timer = setInterval(tick, 60_000);
  window.addEventListener("focus", tick);
  return () => {
    if (timer) clearInterval(timer);
    timer = null;
    window.removeEventListener("focus", tick);
  };
};
