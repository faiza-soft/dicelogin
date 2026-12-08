import { execFileSync } from "child_process";
import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, describe, expect, it, vi } from "vitest";
vi.mock("electron", () => ({ app: { getPath: () => os.tmpdir(), on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));
import type { CdpPipe } from "./cdpPipe";
import { setCookiesRetrying } from "./cookies";
import { grantSandboxAccess } from "./engines";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "dl-sandbox-"));
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

describe.runIf(process.platform === "win32")("a downloaded DiceCore's folder on Windows", () => {
  it("lets Chrome's sandbox (app containers) read and run it, once", async () => {
    const dir = path.join(tmp, "chrome-win64");
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, "chrome.exe"), "");
    await grantSandboxAccess(dir);
    const acl = execFileSync("icacls", [path.join(dir, "chrome.exe")], { encoding: "utf8" });
    expect(acl).toMatch(/ALL RESTRICTED APPLICATION PACKAGES:.*\(RX\)|S-1-15-2-2:.*\(RX\)/);
    expect(acl).toMatch(/ALL APPLICATION PACKAGES:.*\(RX\)|S-1-15-2-1:.*\(RX\)/);
    expect(fs.existsSync(path.join(dir, ".dicelogin-sandbox"))).toBe(true);
  });
});

describe("imported cookies", () => {
  const fake = (answers: ("ok" | "silent" | "error")[]) => {
    const calls: number[] = [];
    const cdp = {
      send: vi.fn(async (_m: string, _p: unknown, timeout: number) => {
        calls.push(timeout);
        const a = answers.shift();
        if (a === "silent") throw new Error("Chrome did not answer Storage.setCookies.");
        if (a === "error") throw new Error("Invalid cookie fields");
        return {};
      }),
    } as unknown as CdpPipe;
    return { cdp, calls };
  };

  it("are sent again when Chrome lost the first request (its network service restarted)", async () => {
    const { cdp, calls } = fake(["silent", "ok"]);
    await setCookiesRetrying(cdp, []);
    expect(calls).toEqual([30_000, 30_000]); // still a minute at most
  });

  it("give up after the second silence, and never retry a real error", async () => {
    await expect(setCookiesRetrying(fake(["silent", "silent", "ok"]).cdp, [])).rejects.toThrow(/did not answer/);
    const once = fake(["error", "ok"]);
    await expect(setCookiesRetrying(once.cdp, [])).rejects.toThrow(/Invalid cookie/);
    expect(once.calls).toHaveLength(1);
  });
});
