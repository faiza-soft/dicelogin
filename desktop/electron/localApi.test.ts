import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: { getPath: () => "", getVersion: () => "0.0.0", on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));
vi.mock("./launcher", () => ({ automationOf: () => null, isProfileRunning: () => false, runningIds: () => [], stopProfile: vi.fn() }));

import { forwardPath } from "./localApi";

const ID = "cmabc123def456ghi";

describe("Local API: which requests are passed on to DiceLogin", () => {
  it.each([
    ["POST", "/api/v1/profiles", "/profiles"],
    ["PATCH", `/api/v1/profiles/${ID}`, `/profiles/${ID}`],
    ["DELETE", `/api/v1/profiles/${ID}`, `/profiles/${ID}`],
    ["GET", `/api/v1/profiles/${ID}/activity`, `/profiles/${ID}/activity`],
    ["POST", "/api/v1/groups", "/groups"],
    ["POST", "/api/v1/proxies/bulk-delete", "/proxies/bulk-delete"],
  ])("%s %s → %s", (method, path, want) => {
    expect(forwardPath(method, path)).toBe(want);
  });

  it.each([
    ["GET", "/api/v1/profiles"], // answered by the Local API itself
    ["DELETE", "/api/v1/profiles"],
    ["POST", `/api/v1/profiles/${ID}/clone`],
    ["PATCH", "/api/v1/profiles/../account/password"],
    ["GET", "/api/v1/account/overview"],
    ["POST", "/api/v1/api-keys"],
    ["GET", "/profiles"],
  ])("refuses %s %s", (method, path) => {
    expect(forwardPath(method, path)).toBeNull();
  });
});
