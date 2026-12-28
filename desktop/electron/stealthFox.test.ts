import fs from "fs";
import os from "os";
import path from "path";
import { describe, expect, it, vi } from "vitest";
import { isStealthExe, isStealthVersion, joinConfig, pickStealthRelease, stealthConfig, stealthEnv, stealthIdentity, stealthOsOf } from "./stealthFox";

const asset = (name: string, digest: string | null = `sha256:${"a".repeat(64)}`) => ({ name, browser_download_url: `https://github.com/daijro/camoucat/releases/download/x/${name}`, digest });

describe("stealth DiceFox engine", () => {
  it("knows its versions, its program and the systems it pretends to be", () => {
    expect(isStealthVersion("159.0-beta.48")).toBe(true);
    expect(isStealthVersion("161.0")).toBe(false);
    expect(isStealthExe("C:/e/159.0-beta.48/camoucat.exe")).toBe(true);
    expect(isStealthExe("/e/Camoucat.app/Contents/MacOS/camoucat")).toBe(true);
    expect(isStealthExe("C:/Program Files/Mozilla Firefox/firefox.exe")).toBe(false);
    expect(stealthOsOf("mac")).toBe("macos");
    expect(stealthOsOf("android")).toBeUndefined();
  });

  it("takes the newest stable release with a checksum, for this computer", () => {
    const releases = [
      { tag_name: "v159.0-beta.54", prerelease: true, draft: false, assets: [asset("camoucat-159.0-beta.54-win.x86_64.zip")] },
      { tag_name: "v159.0-beta.49", prerelease: false, draft: false, assets: [asset("camoucat-159.0-beta.49-win.x86_64.zip", null)] },
      { tag_name: "v159.0-beta.48", prerelease: false, draft: false, assets: [asset("camoucat-159.0-beta.48-mac.arm64.zip"), asset("camoucat-159.0-beta.48-win.x86_64.zip")] },
      { tag_name: "font-bundle-v2", prerelease: false, draft: false, assets: [] },
    ];
    expect(pickStealthRelease(releases, "windows", "x64")).toEqual({
      major: 159,
      version: "159.0-beta.48",
      url: "https://github.com/daijro/camoucat/releases/download/x/camoucat-159.0-beta.48-win.x86_64.zip",
      sha256: "a".repeat(64),
    });
    expect(pickStealthRelease(releases, "mac", "arm64")?.version).toBe("159.0-beta.48");
    expect(pickStealthRelease(releases, "linux", "x64")).toBeNull();
  });

  it("splits the config into parts the system takes, and joins them back", () => {
    const config = { "navigator.platform": "Win32", fonts: Array.from({ length: 400 }, (_, i) => `Font ${i} – é`) };
    const env = stealthEnv(config, "windows");
    expect(Object.keys(env).length).toBeGreaterThan(2);
    expect(Object.values(env).every((v) => v.length <= 2047 && /^[\x20-\x7e]*$/.test(v))).toBe(true);
    expect(joinConfig(env)).toEqual(config);
  });

  it("puts this start's place, language and address over the kept device", () => {
    const c = stealthConfig(
      { v: 1, key: "", config: { "navigator.platform": "MacIntel", "window.devicePixelRatio": 2 }, prefs: {} },
      { timezone: "Asia/Tokyo", geolocation: { latitude: 1, longitude: 2, accuracy: 30 }, language: "de-DE", publicIp: "203.0.113.5", dpr: 1.25 },
    );
    expect(c).toMatchObject({
      "navigator.platform": "MacIntel",
      "window.devicePixelRatio": 1.25,
      timezone: "Asia/Tokyo",
      "geolocation:latitude": 1,
      "navigator.language": "de-DE",
      "locale:language": "de",
      "locale:region": "DE",
      "locale:script": "Latn",
      "webrtc:ipv4": "203.0.113.5",
    });
  });

  it("keeps the profile's device, and draws a new one when its system changes", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-stealth-"));
    let n = 0;
    const draw = vi.fn(async () => ({ v: 1 as const, key: "", config: { n: ++n }, prefs: {} }));
    const drawKeyed = async (exe: string, i: { os: string }) => ({ ...(await draw()), key: JSON.stringify([i.os, 159, null, null]) });
    const a = await stealthIdentity(dir, "x", { os: "windows", major: 159 }, drawKeyed as never);
    const b = await stealthIdentity(dir, "x", { os: "windows", major: 159 }, drawKeyed as never);
    expect(b.config).toEqual(a.config);
    const c = await stealthIdentity(dir, "x", { os: "macos", major: 159 }, drawKeyed as never);
    expect(c.config).not.toEqual(a.config);
    expect(draw).toHaveBeenCalledTimes(2);
    fs.rmSync(dir, { recursive: true, force: true });
  });
});
