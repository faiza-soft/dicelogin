// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClearCacheButton from "./ClearCacheButton";

const MB = 1024 ** 2;
afterEach(() => {
  cleanup();
  Object.assign(window, { dicelogin: undefined });
});

describe("Clear cache in the top bar", () => {
  it("shows the size, clears every profile's cache, then shows the new size", async () => {
    let size = 1100 * MB;
    const clearCache = vi.fn(async () => {
      const freed = size;
      size = 0;
      return { ok: true, data: { freed, skipped: 0 } };
    });
    Object.assign(window, { dicelogin: { storage: { cache: async () => ({ ok: true, data: size }), clearCache } } });
    await act(async () => void render(<ClearCacheButton />));
    expect(screen.getByRole("button").textContent).toBe("Clear cache1.1 GB");
    await act(async () => void fireEvent.click(screen.getByRole("button")));
    expect(clearCache).toHaveBeenCalledWith(null);
    expect(screen.getByRole("button").textContent).toBe("Clear cache0 MB");
  });

  it("isn't there in a web browser", async () => {
    await act(async () => void render(<ClearCacheButton />));
    expect(screen.queryByRole("button")).toBeNull();
  });
});
