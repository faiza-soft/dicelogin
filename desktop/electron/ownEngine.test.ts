import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { OWN_REPO, browserVersionOf, engineSwitches, isOwnVersion, pickOwnRelease, planEngine, writeChromeFixedFont, type EngineSwitch } from "./ownEngine";
import { protectionScript, readProtection } from "./protection";

const ALL = new Set<EngineSwitch>(["seed", "standard-fonts", "cores", "memory", "hide-local-voices", "webgl-image", "gpu", "hide-webgpu", "os-fonts", "platform"]);
const SEED = "0123456789abcdef";
// what the app's form saves for a new profile
const settings = (more: Record<string, unknown> = {}) => readProtection({ enabled: true, seed: SEED, noise: 2, webglImage: false, ...more });
const hw = { standardFonts: false };

describe("DiceLogin's own engine", () => {
  let dir = "";
  afterEach(() => dir && fs.rmSync(dir, { recursive: true, force: true }));

  it("knows a build by its file, and ignores names it doesn't know", () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-engine-"));
    const exe = path.join(dir, "chrome.exe");
    expect(engineSwitches(exe).size).toBe(0);
    const file = path.join(dir, "dicelogin-engine.json");
    fs.writeFileSync(file, "not json");
    expect(engineSwitches(exe).size).toBe(0);
    fs.writeFileSync(file, JSON.stringify({ switches: ["seed", "something-new"] }));
    expect([...engineSwitches(exe)]).toEqual(["seed"]);
  });

  it("a new profile needs no page script at all, in pages and in workers", () => {
    const plan = planEngine(ALL, settings(), { ...hw, cores: 6 }, "windows", "windows");
    expect(plan.args).toEqual([`--dice-seed=${SEED}`, "--dice-standard-fonts", "--dice-cores=6"]);
    expect(protectionScript(plan.protection, "windows")).toBeNull();
    expect(protectionScript(plan.protection, "windows", plan.workerCores)).toBeNull();
  });

  it("any other Chrome works as before", () => {
    const p = settings({ deviceMemory: 8 });
    const plan = planEngine(new Set(), p, { standardFonts: true, cores: 6 }, "windows", "windows");
    expect(plan).toEqual({ args: [], protection: p, workerCores: 6, workerPlatform: undefined, fontsOs: null });
    expect(planEngine(new Set(), null, hw, "windows", "windows")).toEqual({ args: [], protection: null, workerCores: undefined, workerPlatform: undefined, fontsOs: null });
  });

  it("Protection off: nothing is changed that wasn't chosen", () => {
    expect(planEngine(ALL, null, hw, "windows", "windows").args).toEqual([]);
    expect(planEngine(ALL, null, { standardFonts: true, cores: 4 }, "windows", "windows").args).toEqual(["--dice-standard-fonts", "--dice-cores=4"]);
  });

  it("the script keeps what the engine can't do", () => {
    const plan = planEngine(new Set<EngineSwitch>(["seed", "standard-fonts", "memory"]), settings({ audio: false, webgl: "masked", deviceMemory: 1 }), hw, "windows", "windows");
    expect(plan.args).toEqual(["--dice-standard-fonts"]);
    expect(plan.protection).toMatchObject({ canvas: true, audio: false, webgl: "masked", deviceMemory: 1 });
    expect(planEngine(ALL, settings({ deviceMemory: 4 }), hw, "windows", "windows").args).toContain("--dice-memory=4");
  });

  it("a profile for another system hides this computer's voices, and keeps its fonts", () => {
    const plan = planEngine(ALL, settings(), hw, "mac", "windows");
    expect(plan.args).toEqual(["--dice-platform=MacIntel", `--dice-seed=${SEED}`, "--dice-fonts-os=mac", "--dice-hide-local-voices"]);
    expect(protectionScript(plan.protection, "mac")).toBeNull();
    // a build that can't: the script does it
    expect(planEngine(new Set<EngineSwitch>(["seed"]), settings(), hw, "mac", "windows").protection?.voices).toBe("os");
  });

  it("workers name the profile's system: the engine does it, or else the workers' script", () => {
    const old = planEngine(new Set(), null, hw, "mac", "windows");
    expect(old.workerPlatform).toBe("MacIntel");
    expect(protectionScript(old.protection, "mac", old.workerCores, old.workerPlatform)).toContain('"platform":"MacIntel"');
    expect(protectionScript(old.protection, "mac")).toBeNull();
    expect(planEngine(ALL, null, hw, "linux", "windows")).toMatchObject({ args: expect.arrayContaining(["--dice-platform=Linux x86_64"]), workerPlatform: undefined });
  });

  it("the WebGL picture, the graphics card and WebGPU without a page script", () => {
    const plan = planEngine(ALL, settings({ webglImage: true, webgl: "masked" }), hw, "mac", "windows");
    expect(plan.args).toContain("--dice-webgl");
    expect(plan.args).toContain("--dice-hide-webgpu");
    expect(plan.args.find((a) => a.startsWith("--dice-gpu-renderer="))).toMatch(/Apple|Intel/);
    expect(plan.protection).toMatchObject({ webglImage: false, webgl: "real", webgpu: "real" });
    expect(protectionScript(plan.protection, "mac")).toBeNull();
    // the WebGL picture comes from the seed, which also changes canvas and sound: with those off the script does it
    expect(planEngine(ALL, settings({ webglImage: true, canvas: false }), hw, "windows", "windows").protection?.webglImage).toBe(true);
    // a build that can't name a card: the script keeps doing it
    expect(planEngine(new Set<EngineSwitch>(["hide-webgpu"]), settings({ webgl: "masked" }), hw, "windows", "windows").protection).toMatchObject({ webgl: "masked" });
  });

  it("a Mac or Linux profile gets that system's fonts and monospace font", () => {
    expect(planEngine(ALL, null, hw, "linux", "windows").fontsOs).toBe("linux");
    expect(planEngine(ALL, null, hw, "windows", "windows").fontsOs).toBeNull();
    expect(planEngine(ALL, null, hw, "android", "windows").fontsOs).toBeNull();
    dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-fixed-"));
    const file = path.join(dir, "Default", "Preferences");
    writeChromeFixedFont(dir, null);
    expect(fs.existsSync(file)).toBe(false);
    writeChromeFixedFont(dir, "mac");
    expect(JSON.parse(fs.readFileSync(file, "utf8")).webkit.webprefs.fonts.fixed.Zyyy).toBe("Courier");
    writeChromeFixedFont(dir, null);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).webkit.webprefs.fonts.fixed.Zyyy).toBeUndefined();
  });
});

describe("its builds", () => {
  const asset = (v: string, digest: string | null = `sha256:${"a".repeat(64)}`) => ({ name: `dicecore-${v}-win.x86_64.zip`, browser_download_url: `https://github.com/${OWN_REPO}/releases/download/v${v}/dicecore-${v}-win.x86_64.zip`, digest });
  const release = (v: string, more: object = {}) => ({ tag_name: `v${v}`, prerelease: false, draft: false, assets: [asset(v)], ...more });

  it("its version is told from Chrome for Testing's, and the browser reports Chromium's", () => {
    expect(isOwnVersion("159.0.8154.112-dice.1")).toBe(true);
    expect(isOwnVersion("159.0.8154.112")).toBe(false);
    expect(browserVersionOf("159.0.8154.112-dice.12")).toBe("159.0.8154.112");
  });

  it("takes the newest release with a checksum, on Windows x64 only", () => {
    const releases = [
      release("159.0.8154.112-dice.2"),
      release("159.0.8154.112-dice.10"),
      release("160.0.1.1-dice.1", { prerelease: true }),
      release("161.0.1.1-dice.1", { assets: [asset("161.0.1.1-dice.1", null)] }),
      release("162.0.1.1-dice.1", { assets: [{ ...asset("162.0.1.1-dice.1"), browser_download_url: "https://example.com/x.zip" }] }),
    ];
    expect(pickOwnRelease(releases, "windows", "x64")).toMatchObject({ major: 159, version: "159.0.8154.112-dice.10", sha256: "a".repeat(64) });
    expect(pickOwnRelease(releases, "windows", "arm64")).toBeNull();
    expect(pickOwnRelease(releases, "mac", "arm64")).toBeNull();
    expect(pickOwnRelease([], "windows", "x64")).toBeNull();
  });
});
