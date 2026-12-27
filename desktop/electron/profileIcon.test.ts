import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it, vi } from "vitest";

vi.mock("electron", () => ({ app: { getPath: () => os.tmpdir() }, BrowserWindow: class {}, nativeImage: {} }));

import { badgeLabel, desktopEntry, iconTitle, pngIco, windowClassOf } from "./profileIcon";
import {
  FIREFOX_AUTOCONFIG,
  FIREFOX_AUTOCONFIG_PREFS,
  FIREFOX_BADGE_PREF,
  FIREFOX_CONTROL_PREF,
  FIREFOX_FRAME_SCRIPT,
  FIREFOX_PHONE_PREF,
  hasFirefoxScript,
  installFirefoxScript,
} from "./firefoxDock";

describe("profile icon", () => {
  it("shows a number only for a real profile number", () => {
    expect(badgeLabel(12)).toBe("12");
    expect(badgeLabel(0)).toBe("");
    expect(badgeLabel(undefined)).toBe("");
    expect(badgeLabel(2.5)).toBe("");
    expect(badgeLabel("12")).toBe("");
  });

  it("names the taskbar button after the number and the profile", () => {
    expect(iconTitle(12, "Shop")).toBe("#12 · Shop");
    expect(iconTitle(undefined, "Shop")).toBe("Shop");
    expect(iconTitle(3, "")).toBe("#3 · Untitled profile");
    expect(iconTitle(3, "a\tb\nc")).toBe("#3 · a b c");
  });

  it("gives each profile a window class that a .desktop file name can carry", () => {
    expect(windowClassOf("cmAbC123xyz")).toBe("dicelogin-profile-cmabc123xyz");
  });

  it("writes an .ico that holds the PNG pictures", () => {
    const a = Buffer.from([1, 2, 3]);
    const b = Buffer.from([4, 5]);
    const ico = pngIco([
      { size: 256, png: a },
      { size: 16, png: b },
    ]);
    expect(ico.readUInt16LE(2)).toBe(1);
    expect(ico.readUInt16LE(4)).toBe(2);
    expect(ico.readUInt8(6)).toBe(0); // 256 is written as 0
    expect(ico.readUInt8(22)).toBe(16);
    const firstAt = ico.readUInt32LE(6 + 12);
    const secondAt = ico.readUInt32LE(22 + 12);
    expect(ico.subarray(firstAt, firstAt + 3)).toEqual(a);
    expect(ico.subarray(secondAt, secondAt + 2)).toEqual(b);
    expect(ico.length).toBe(6 + 32 + 5);
  });

  it("makes a hidden .desktop entry that matches the window class", () => {
    const e = desktopEntry("dicelogin-profile-abc", "#2 · Shop\nx", "/icons/a.png");
    expect(e).toContain("StartupWMClass=dicelogin-profile-abc\n");
    expect(e).toContain("Icon=/icons/a.png\n");
    expect(e).toContain("Name=#2 · Shop x\n");
    expect(e).toContain("NoDisplay=true\n");
  });
});

describe("DiceFox Dock badge (macOS)", () => {
  it("installs the autoconfig script once into the engine", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-fxdock-"));
    expect(installFirefoxScript(dir)).toBe(true);
    expect(fs.readFileSync(path.join(dir, "dicelogin.cfg"), "utf-8")).toBe(FIREFOX_AUTOCONFIG);
    expect(fs.readFileSync(path.join(dir, "defaults", "pref", "dicelogin-autoconfig.js"), "utf-8")).toBe(FIREFOX_AUTOCONFIG_PREFS);
    expect(installFirefoxScript(dir)).toBe(true);
    if (process.platform !== "darwin") {
      expect(hasFirefoxScript(path.join(dir, "firefox.exe"))).toBe(true);
      fs.writeFileSync(path.join(dir, "dicelogin.cfg"), "// an older script");
      expect(hasFirefoxScript(path.join(dir, "firefox.exe"))).toBe(false);
    }
    fs.rmSync(dir, { recursive: true, force: true });
  });

  it("the script starts with a comment line (Firefox skips the first line) and reads the profile's pref", () => {
    expect(FIREFOX_AUTOCONFIG.startsWith("//")).toBe(true);
    expect(FIREFOX_AUTOCONFIG).toContain(`getStringPref("${FIREFOX_BADGE_PREF}"`);
    expect(FIREFOX_AUTOCONFIG).toContain(`getBoolPref("${FIREFOX_PHONE_PREF}", false)`);
    expect(FIREFOX_AUTOCONFIG).toContain("devtools/client/responsive/manager");
    expect(FIREFOX_AUTOCONFIG).toContain(`getStringPref("${FIREFOX_CONTROL_PREF}", "")`);
    // the window tools' socket: only on 127.0.0.1, and only for whoever sends the secret first
    expect(FIREFOX_AUTOCONFIG).toContain("server.init(port, true, 4)");
    expect(FIREFOX_AUTOCONFIG).toContain("if (line !== secret || !secret) { transport.close(0); return; }");
    expect(() => new Function(FIREFOX_AUTOCONFIG)).not.toThrow();
    expect(() => new Function(FIREFOX_FRAME_SCRIPT)).not.toThrow();
    expect(FIREFOX_AUTOCONFIG_PREFS).toContain('pref("general.config.filename", "dicelogin.cfg");');
  });

  it("says so when the engine can't be written", () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dl-fxdock-")), "not-a-dir");
    fs.writeFileSync(file, "");
    expect(installFirefoxScript(file)).toBe(false);
  });
});
