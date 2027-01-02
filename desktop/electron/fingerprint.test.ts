import { describe, expect, it } from "vitest";
import { chromeBrands, alignChromeUa, alignFirefoxUa, firefoxIdentityPrefs, parseResolution, platformFor, resolveHardware, userAgentMetadata, withChromeBrand } from "./fingerprint";

describe("fingerprint", () => {
  it("aligns user-agents with the installed engine", () => {
    const ua = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.1234.5 Safari/537.36";
    expect(alignChromeUa(ua, "158.0.8127.37")).toContain("Chrome/158.0.0.0 Safari");
    expect(alignChromeUa(ua, null)).toBe(ua);
    expect(alignFirefoxUa("Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:160.0) Gecko/20100101 Firefox/160.0", "161.0.2")).toBe(
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:161.0) Gecko/20100101 Firefox/161.0",
    );
  });

  it("reads resolutions", () => {
    expect(parseResolution("1920x1080")).toEqual({ width: 1920, height: 1080, dpr: 1 });
    expect(parseResolution("2560x1440@1.5")).toEqual({ width: 2560, height: 1440, dpr: 1.5 });
    expect(parseResolution("10x10")).toBeNull();
    expect(parseResolution("Based on User-Agent")).toBeNull();
  });

  it("old profiles keep the real hardware", () => {
    // the old defaults were never applied — they must not suddenly change anything
    expect(resolveHardware({ screenResolution: "Predefined", cpuMode: "Custom", cpuCore: "12 cores", doNotTrack: "Default" }, "windows")).toEqual({
      touch: false,
      dnt: null,
      blockMedia: false,
      standardFonts: false,
      blockLocalNetwork: true,
    });
    expect(resolveHardware({ cpuMode: "custom", cpuCore: "8", screenResolution: "custom", customResolutionValue: "1366x768" }, "windows")).toMatchObject({
      cores: 8,
      touch: false,
      screen: { width: 1366, height: 768, dpr: 1 },
    });
    expect(resolveHardware({ cpuMode: "custom", cpuCore: "7" }, "windows").cores).toBeUndefined();
  });

  it("Android and iOS always have a phone's screen", () => {
    expect(resolveHardware(null, "android")).toMatchObject({ phone: true, touch: true, screen: { width: 412, height: 915, dpr: 2.625 } });
    expect(resolveHardware({ screenResolution: "real" }, "ios").screen).toEqual({ width: 393, height: 852, dpr: 3 });
    const chosen = (customResolutionValue: string) => resolveHardware({ screenResolution: "custom", customResolutionValue }, "android").screen;
    expect(chosen("360x800@3")).toEqual({ width: 360, height: 800, dpr: 3 });
    expect(chosen("360x800")).toEqual({ width: 360, height: 800, dpr: 2.625 });
    expect(chosen("1920x1080")).toEqual({ width: 412, height: 915, dpr: 2.625 });
    expect(resolveHardware(null, "windows").screen).toBeUndefined();
    expect(Object.fromEntries(firefoxIdentityPrefs("android", "14", resolveHardware(null, "android")))["dom.meta-viewport.enabled"]).toBe(true);
  });

  it("mobile view off: a phone profile opens as an ordinary window", () => {
    const off = resolveHardware({ mobileView: false }, "android");
    expect([off.touch, off.phone, off.screen]).toEqual([true, undefined, undefined]);
    expect(resolveHardware({ mobileView: false, screenResolution: "custom", customResolutionValue: "1920x1080" }, "ios").screen).toEqual({ width: 1920, height: 1080, dpr: 1 });
    expect(Object.fromEntries(firefoxIdentityPrefs("android", "14", resolveHardware({ mobileView: false }, "android")))["dom.meta-viewport.enabled"]).toBeUndefined();
    expect(resolveHardware({ mobileView: true }, "ios").phone).toBe(true);
  });

  it("platform values per OS", () => {
    expect(platformFor("windows", "10")).toMatchObject({ nav: "Win32", ch: "Windows", chVersion: "10.0.0" });
    expect(platformFor("mac", "15")).toMatchObject({ nav: "MacIntel", ch: "macOS", chVersion: "15.0.0" });
    expect(platformFor("android")).toMatchObject({ ch: "Android", mobile: true });
  });

  it("Client Hints keep real brands and use the full engine version", () => {
    const m = userAgentMetadata("mac", "15", "158.0.8127.37", {
      brands: [{ brand: "Google Chrome", version: "158" }],
      fullVersionList: [{ brand: "Google Chrome", version: "158.0.8127.37" }],
    });
    expect(m).toMatchObject({ platform: "macOS", fullVersion: "158.0.8127.37", brands: [{ brand: "Google Chrome", version: "158" }] });
    const fallback = userAgentMetadata("windows", "11", "158.0.8127.37");
    expect(fallback.fullVersionList.find((b) => b.brand === "Google Chrome")?.version).toBe("158.0.8127.37");
  });

  it("DiceFox prefs", () => {
    const prefs = Object.fromEntries(firefoxIdentityPrefs("mac", "15", { cores: 4, touch: false, dnt: true, blockMedia: true, standardFonts: true, blockLocalNetwork: true }));
    expect(prefs).toMatchObject({
      "general.platform.override": "MacIntel",
      "dom.maxHardwareConcurrency": 4,
      "privacy.donottrackheader.enabled": true,
      "permissions.default.camera": 2,
      "layout.css.font-visibility.standard": 1,
      "permissions.default.loopback-network": 2,
      "permissions.default.local-network": 2,
    });
  });

  it("port-scan protection is on unless the profile turns it off", () => {
    expect(resolveHardware(null, "windows").blockLocalNetwork).toBe(true);
    expect(resolveHardware({ portScanProtection: "Enable" }, "windows").blockLocalNetwork).toBe(true);
    expect(resolveHardware({ portScanProtection: "Disable" }, "windows").blockLocalNetwork).toBe(false);
  });
});

describe("Google Chrome among the brands of a plain Chromium", () => {
  const grease = { brand: "Not)A;Brand", version: "24" };
  const names = (major: string) => withChromeBrand([grease, { brand: "Chromium", version: major }], major).map((b) => b.brand);
  it("goes where Chrome itself puts it", () => {
    expect(names("120")).toEqual(["Not)A;Brand", "Chromium", "Google Chrome"]);
    expect(names("131")).toEqual(["Google Chrome", "Chromium", "Not)A;Brand"]);
  });
  it("without the browser's answer: the same list, from its version", () => {
    // as Chrome 131 and DiceCore 159 send them
    expect(chromeBrands("131.0.6778.86")).toEqual([{ brand: "Google Chrome", version: "131" }, { brand: "Chromium", version: "131" }, { brand: "Not_A Brand", version: "24" }]);
    expect(chromeBrands("159.0.8154.112", true)).toEqual([{ brand: "Google Chrome", version: "159.0.8154.112" }, { brand: "Not/A)Brand", version: "8.0.0.0" }, { brand: "Chromium", version: "159.0.8154.112" }]);
  });
  it("Chrome's own list stays as it is", () => {
    const real = [{ brand: "Google Chrome", version: "159" }, grease, { brand: "Chromium", version: "159" }];
    expect(withChromeBrand(real, "159")).toBe(real);
  });
});
