// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LowDiskBanner from "./LowDiskBanner";

const GB = 1024 ** 3;
const show = async (frees: number[]) => {
  const clearCache = vi.fn(async () => ({ ok: true, data: { freed: GB, skipped: 0 } }));
  let i = 0;
  Object.assign(window, { dicelogin: { storage: { disk: async () => ({ ok: true, data: { free: frees[Math.min(i++, frees.length - 1)], total: 237 * GB } }), clearCache } } });
  await act(async () => void render(<LowDiskBanner />));
  return clearCache;
};
afterEach(cleanup);

describe("low disk space", () => {
  it("says nothing with enough space", async () => {
    await show([12 * GB]);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("warns below 5 GB; clearing the cache of all profiles makes it go away once there's enough", async () => {
    const clearCache = await show([4.5 * GB, 6 * GB]);
    expect(screen.getByText(/Only 4\.5 GB free/)).toBeTruthy();
    await act(async () => void fireEvent.click(screen.getByText("Clear cache")));
    expect(clearCache).toHaveBeenCalledWith(null);
    expect(screen.queryByRole("status")).toBeNull();
  });

  it("can be hidden", async () => {
    await show([GB]);
    fireEvent.click(screen.getByLabelText("Hide"));
    expect(screen.queryByRole("status")).toBeNull();
  });
});
