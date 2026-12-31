import path from "path";
import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: { getPath: () => "", on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));

import { cftExecutable, parsePs, psTimeSeconds, secureStorageReady } from "./platform";
import { osMismatchWarning } from "./launcher";

describe("ps output (macOS / Linux)", () => {
  it("reads every time format ps uses", () => {
    expect(psTimeSeconds("00:05")).toBe(5);
    expect(psTimeSeconds("1:02.50")).toBe(62.5); // macOS: m:ss.cc
    expect(psTimeSeconds("01:02:03")).toBe(3723);
    expect(psTimeSeconds("2-00:00:01")).toBe(172801);
  });
  it("turns lines into processes (memory in bytes, CPU in 100 ns)", () => {
    const out = "  101     1  20480 00:01:00\n  102   101   1024 0:02.00\n bad line\n";
    expect(parsePs(out)).toEqual([
      { pid: 101, parent: 1, memory: 20480 * 1024, cpu100ns: 60 * 1e7 },
      { pid: 102, parent: 101, memory: 1024 * 1024, cpu100ns: 2 * 1e7 },
    ]);
  });
});

describe("Chrome for Testing downloads", () => {
  it("knows where the program is for each system", () => {
    expect(cftExecutable("win64")).toBe(path.join("chrome-win64", "chrome.exe"));
    expect(cftExecutable("linux64")).toBe(path.join("chrome-linux64", "chrome"));
    expect(cftExecutable("mac-arm64")).toBe(path.join("chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"));
  });
});

describe("profile system vs this computer", () => {
  it("warns only for a different desktop system", () => {
    expect(osMismatchWarning("windows", "windows")).toBeNull();
    expect(osMismatchWarning("windows", "mac")).toMatch(/set up as Windows but runs on macOS/);
    expect(osMismatchWarning("mac", "linux")).toMatch(/macOS but runs on Linux/);
    expect(osMismatchWarning("android", "windows")).toBeNull();
    expect(osMismatchWarning("mac", "windows", true)).toMatch(/DiceFox profile hides it better/);
    expect(osMismatchWarning("mac", "windows")).not.toMatch(/DiceFox/);
  });
});

describe("secure storage", () => {
  it("a Linux desktop without a keyring isn't secure storage", () => {
    const linux = Object.getOwnPropertyDescriptor(process, "platform")!;
    Object.defineProperty(process, "platform", { value: "linux" });
    try {
      expect(secureStorageReady({ isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "basic_text" })).toBe(false);
      expect(secureStorageReady({ isEncryptionAvailable: () => true, getSelectedStorageBackend: () => "gnome_libsecret" })).toBe(true);
    } finally {
      Object.defineProperty(process, "platform", linux);
    }
    expect(secureStorageReady({ isEncryptionAvailable: () => false })).toBe(false);
  });
});
