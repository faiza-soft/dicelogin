// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgetDeleted } from "./deletedProfiles";

const forget = vi.fn(async (ids: string[]) => ({ ok: true as const, data: ids.filter((id) => id !== "in-use") }));
beforeEach(() => {
  localStorage.clear();
  forget.mockClear();
  Object.assign(window, { dicelogin: { sync: { forget } } });
});

describe("profiles deleted forever", () => {
  it("their browser data is deleted once; one in use is tried again next time", async () => {
    await forgetDeleted(["a", "in-use"]);
    expect(forget).toHaveBeenCalledWith(["a", "in-use"]);
    await forgetDeleted();
    expect(forget).toHaveBeenLastCalledWith(["in-use"]);
    forget.mockResolvedValueOnce({ ok: true, data: ["in-use"] });
    await forgetDeleted();
    forget.mockClear();
    await forgetDeleted();
    expect(forget).not.toHaveBeenCalled();
  });

  it("asks in groups of 500, and does nothing in a web browser", async () => {
    await forgetDeleted(Array.from({ length: 501 }, (_, i) => `p${i}`));
    expect(forget.mock.calls.map((c) => c[0].length)).toEqual([500, 1]);
    Object.assign(window, { dicelogin: undefined });
    await expect(forgetDeleted(["a"])).resolves.toBeUndefined();
  });
});
