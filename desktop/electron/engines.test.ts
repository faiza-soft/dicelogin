import { describe, expect, it, vi } from "vitest";
vi.mock("electron", () => ({ app: { getPath: () => "", on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));

import { firefoxMajors, withRetries } from "./engines";
import { staleEngines } from "./browsers";

describe("firefoxMajors (Mozilla's release list → one version per major)", () => {
  const releases = [
    { version: "161.0", category: "major", date: "2026-12-01" },
    { version: "161.0.1", category: "stability", date: "2026-12-02" },
    { version: "160.0", category: "major", date: "2026-11-17" },
    { version: "160.0.1", category: "stability", date: "2026-11-18" },
    { version: "162.0b5", category: "dev", date: "2026-12-04" },
    { version: "153.8.0esr", category: "esr", date: "2026-12-02" },
    { version: "159.0.10", category: "stability", date: "2026-11-10" },
    { version: "159.0.9", category: "stability", date: "2026-11-09" },
    { version: "140.0", category: "major", date: "2026-01-01" },
  ];

  it("takes the newest build of each major, newest first, without betas or ESR", () => {
    expect(firefoxMajors(releases, "161.0.1")).toEqual([
      { major: 161, version: "161.0.1", stable: true },
      { major: 160, version: "160.0.1", stable: false },
      { major: 159, version: "159.0.10", stable: false },
    ]);
  });

  it("offers only the last ten majors", () => {
    expect(firefoxMajors(releases, "161.0.1", 2).map((r) => r.major)).toEqual([161, 160]);
  });
});

describe("staleEngines (what the upkeep removes)", () => {
  const DAY = 86_400_000;
  const now = Date.UTC(2026, 11, 6);
  const installed = [
    { version: "158.0.1", major: 158 },
    { version: "157.0.1", major: 157 },
    { version: "150.0.1", major: 150 },
  ];
  it("keeps the newest, and anything used in the last 30 days", () => {
    const used: Record<string, number> = { "158.0.1": now - 90 * DAY, "157.0.1": now - 5 * DAY, "150.0.1": now - 31 * DAY };
    expect(staleEngines(installed, (v) => used[v], now).map((e) => e.version)).toEqual(["150.0.1"]);
  });
});

describe("withRetries (engine downloads try again)", () => {
  it("tries again after a failure and returns the first success", async () => {
    const seen: number[] = [];
    const step = vi.fn(async (attempt: number) => {
      if (attempt < 3) throw new Error(`cut off ${attempt}`);
      return "ok";
    });
    await expect(withRetries(step, { waits: [0], onRetry: (_e, a) => seen.push(a) })).resolves.toBe("ok");
    expect(step).toHaveBeenCalledTimes(3);
    expect(seen).toEqual([1, 2]);
  });

  it("gives up after the last try with the last error", async () => {
    const step = vi.fn(async (attempt: number) => {
      throw new Error(`timed out ${attempt}`);
    });
    await expect(withRetries(step, { tries: 3, waits: [0] })).rejects.toThrow("timed out 3");
    expect(step).toHaveBeenCalledTimes(3);
  });

  it("doesn't try again when there is nothing to download", async () => {
    const step = vi.fn(async () => {
      throw Object.assign(new Error("not for this computer"), { final: true });
    });
    await expect(withRetries(step, { waits: [0] })).rejects.toThrow("not for this computer");
    expect(step).toHaveBeenCalledTimes(1);
  });
});
