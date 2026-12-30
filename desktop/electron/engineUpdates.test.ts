import { describe, expect, it, vi } from "vitest";
vi.mock("electron", () => ({ app: { getPath: () => "", on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));

import { newVersions } from "./browsers";

const offer = (major: number, stable = false) => ({ major, version: `${major}.0.0.2`, url: "", stable });
const available = [offer(160, true), offer(159)];

describe("newVersions (what the user is asked about)", () => {
  it("offers a new stable version, not a fix of one that is here", () => {
    expect(newVersions("chromium", [{ major: 159 }], available, null).map((u) => u.major)).toEqual([160]);
    expect(newVersions("chromium", [{ major: 160 }, { major: 159 }], available, null)).toEqual([]);
  });

  it("offers nothing for an engine that was never used here, or when a newer one is here", () => {
    expect(newVersions("firefox", [], available, { major: 160, version: "160.0-beta.1" })).toEqual([]);
    expect(newVersions("chromium", [{ major: 161 }], available, null)).toEqual([]);
  });

  it("compares the stealth engine only with the stealth engine", () => {
    const here = [{ major: 160 }, { major: 159, stealth: true }];
    expect(newVersions("firefox", here, available, { major: 160, version: "160.0-beta.1" })).toEqual([{ engine: "firefox", major: 160, version: "160.0-beta.1", stealth: true }]);
  });
});
