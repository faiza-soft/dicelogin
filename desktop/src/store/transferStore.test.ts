import { beforeEach, describe, expect, it, vi } from "vitest";

// Profile transfers on this computer: the lists from the server, and the browser data of profiles that
// moved to another account — deleted once, never while a profile is open (electron/sync.ts skips those).

const lists = { incoming: [], outgoing: [], waiting: 0, inTransfer: [] as string[], movedAway: [] as string[] };
vi.mock("@/services/transfer.service", () => ({ listTransfers: vi.fn(async () => structuredClone(lists)) }));

const store = new Map<string, string>();
const forget = vi.fn(async (ids: string[]) => ({ ok: true as const, data: ids.filter((id) => id !== "still-open-001") }));
Object.assign(globalThis, {
  window: { dicelogin: { sync: { forget } } },
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
});

const { useTransfers } = await import("./transferStore");
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("transfer store", () => {
  beforeEach(() => {
    store.clear();
    forget.mockClear();
    Object.assign(lists, { waiting: 0, inTransfer: [], movedAway: [] });
  });

  it("keeps the badge count and the profiles waiting to move", async () => {
    Object.assign(lists, { waiting: 2, inTransfer: ["p-waiting-001"] });
    await useTransfers.getState().refresh();
    expect(useTransfers.getState()).toMatchObject({ loaded: true, waiting: 2, inTransfer: ["p-waiting-001"] });
  });

  it("deletes moved profiles' browser data once, and tries an open one again later", async () => {
    lists.movedAway = ["moved-away-001", "still-open-001"];
    await useTransfers.getState().refresh();
    await settle();
    expect(forget).toHaveBeenCalledWith(["moved-away-001", "still-open-001"]);

    // next look: the deleted one isn't asked again, the open one is
    await useTransfers.getState().refresh();
    await settle();
    expect(forget).toHaveBeenLastCalledWith(["still-open-001"]);
    expect(JSON.parse(store.get("dicelogin.transfers.forgotten")!)).toEqual(["moved-away-001"]);
  });

  it("asks nothing when no profile moved away", async () => {
    await useTransfers.getState().refresh();
    await settle();
    expect(forget).not.toHaveBeenCalled();
  });

  it("a failed delete is tried again next time", async () => {
    lists.movedAway = ["moved-away-002"];
    forget.mockResolvedValueOnce({ ok: false, error: "Not allowed." } as never);
    await useTransfers.getState().refresh();
    await settle();
    await useTransfers.getState().refresh();
    await settle();
    expect(forget).toHaveBeenCalledTimes(2);
    expect(JSON.parse(store.get("dicelogin.transfers.forgotten")!)).toEqual(["moved-away-002"]);
  });
});
