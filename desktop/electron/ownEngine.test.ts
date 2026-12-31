import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { engineSwitches, planEngine, type EngineSwitch } from "./ownEngine";
import { protectionScript, readProtection } from "./protection";

const ALL = new Set<EngineSwitch>(["seed", "standard-fonts", "cores", "memory", "hide-local-voices"]);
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
    expect(plan).toEqual({ args: [], protection: p, workerCores: 6 });
    expect(planEngine(new Set(), null, hw, "windows", "windows")).toEqual({ args: [], protection: null, workerCores: undefined });
  });

  it("Protection off: nothing is changed that wasn't chosen", () => {
    expect(planEngine(ALL, null, hw, "windows", "windows").args).toEqual([]);
    expect(planEngine(ALL, null, { standardFonts: true, cores: 4 }, "windows", "windows").args).toEqual(["--dice-standard-fonts", "--dice-cores=4"]);
  });

  it("the script keeps what the engine can't do", () => {
    const plan = planEngine(ALL, settings({ audio: false, webgl: "masked", deviceMemory: 1 }), hw, "windows", "windows");
    expect(plan.args).toEqual(["--dice-standard-fonts"]);
    expect(plan.protection).toMatchObject({ canvas: true, audio: false, webgl: "masked", deviceMemory: 1 });
    expect(planEngine(ALL, settings({ deviceMemory: 4 }), hw, "windows", "windows").args).toContain("--dice-memory=4");
  });

  it("a profile for another system hides this computer's voices, and keeps its fonts", () => {
    const plan = planEngine(ALL, settings(), hw, "mac", "windows");
    expect(plan.args).toEqual([`--dice-seed=${SEED}`, "--dice-hide-local-voices"]);
    expect(protectionScript(plan.protection, "mac")).toBeNull();
    // a build that can't: the script does it
    expect(planEngine(new Set<EngineSwitch>(["seed"]), settings(), hw, "mac", "windows").protection?.voices).toBe("os");
  });
});
