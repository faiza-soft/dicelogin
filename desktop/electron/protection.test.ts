import { describe, expect, it } from "vitest";
import { firefoxProtectionPrefs, gpuFor, protectionScript, readProtection, seedNumber } from "./protection";

const SEED = "0123456789abcdef0123456789abcdef";

describe("extra protection", () => {
  it("is off unless enabled with a seed", () => {
    expect(readProtection(null)).toBeNull();
    expect(readProtection({ enabled: false, seed: SEED })).toBeNull();
    expect(readProtection({ enabled: true })).toBeNull();
    expect(protectionScript(null, "windows")).toBeNull();
    expect(firefoxProtectionPrefs(null)).toEqual([]);
  });

  it("odd values fall back to safe defaults", () => {
    const p = readProtection({ enabled: true, seed: SEED, deviceMemory: 3, webgl: "nvidia", mediaDevices: { audioinput: 99, videoinput: -2 } })!;
    expect(p.deviceMemory).toBeNull();
    expect(p.webgl).toBe("real");
    expect(p.mediaDevices).toEqual({ audioinput: 4, audiooutput: 0, videoinput: 0 });
  });

  it("the same seed always picks the same graphics card; it fits the system", () => {
    expect(gpuFor("windows", SEED)).toEqual(gpuFor("windows", SEED));
    expect(gpuFor("windows", SEED).renderer).toMatch(/D3D11/);
    expect(gpuFor("mac", SEED).renderer).toMatch(/Apple|Intel/);
    expect(seedNumber(SEED)).not.toBe(seedNumber("ffffffffffffffffffffffffffffffff"));
  });

  it("the script carries the settings and is valid JavaScript", () => {
    const js = protectionScript(readProtection({ enabled: true, seed: SEED, webgl: "masked", deviceMemory: 4 }), "windows")!;
    expect(js).toContain('"deviceMemory":4');
    expect(js).toContain('"hideWebgpu":true');
    expect(() => new Function(js)).not.toThrow();
  });
});
