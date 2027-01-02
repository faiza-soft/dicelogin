import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const userData = vi.hoisted(() => ({ dir: "" }));
vi.mock("electron", () => ({ app: { getPath: () => userData.dir, on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));
vi.mock("./platform", async (original) => ({ ...(await original<object>()), hostOs: () => "windows", cftExecutable: () => path.join("chrome-win64", "chrome.exe") }));

import { pickBrowser } from "./browsers";
import { engineFor, listInstalled, prepareOwnCore, removeReplaced, setEnginesDir, stealthInstalled } from "./engines";
import { lastChromeMajor } from "./ownEngine";

const OWN = "159.0.8154.112-dice.1";
let engines = "";
const add = (version: string) => {
  const dir = path.join(engines, version, "chrome-win64");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "chrome.exe"), "");
  fs.writeFileSync(path.join(dir, ".dicelogin-sandbox"), ""); // its access is already set
};
const turn = (stealthCore: boolean) => fs.writeFileSync(path.join(userData.dir, "settings.json"), JSON.stringify({ stealthCore }));

beforeAll(() => {
  for (const k of ["CHROMIUM_PATH", "DICELOGIN_SYSTEM_BROWSERS"]) delete process.env[k];
  userData.dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-own-"));
  engines = path.join(userData.dir, "engines");
  setEnginesDir(engines);
  add("159.0.8154.112");
  add(OWN);
});
afterAll(() => fs.rmSync(userData.dir, { recursive: true, force: true }));

describe("the stealth DiceCore engine, installed", () => {
  it("opens profiles on Auto only when it's turned on; a fixed version and phones keep Chrome for Testing", async () => {
    turn(false);
    expect((await pickBrowser("chromium", "auto", null, true)).exe).not.toContain("-dice.");
    turn(true);
    const picked = await pickBrowser("chromium", "auto", null, true);
    expect(picked.exe).toContain(OWN);
    expect(picked.version).toBe("159.0.8154.112");
    expect((await pickBrowser("chromium", "manual", 159, true)).exe).not.toContain("-dice.");
    expect((await pickBrowser("chromium", "auto", null, false)).exe).not.toContain("-dice.");
  });

  it("a profile last used in a much newer Chrome stays in the standard engine, and says why", async () => {
    turn(true);
    const dir = path.join(userData.dir, "profile");
    fs.mkdirSync(path.join(dir, "Default"), { recursive: true });
    const open = () => pickBrowser("chromium", "auto", null, true, lastChromeMajor(dir));
    expect(lastChromeMajor(dir)).toBeNull();
    expect((await open()).exe).toContain(OWN);
    fs.writeFileSync(path.join(dir, "Last Version"), "159.0.8154.112");
    expect((await open()).exe).toContain(OWN);
    fs.writeFileSync(path.join(dir, "Last Version"), "160.0.8195.19"); // one version back keeps the data
    expect((await open()).exe).toContain(OWN);
    fs.writeFileSync(path.join(dir, "Last Version"), "161.0.8230.5");
    const kept = await open();
    expect(kept.exe).not.toContain("-dice.");
    expect(kept.warning).toContain("last used in version 161");
    // brought from another computer: only the data is there
    fs.rmSync(path.join(dir, "Last Version"));
    fs.writeFileSync(path.join(dir, "Default", "LocalStorage"), "");
    expect(lastChromeMajor(dir)).toBe(160);
  });

  it("isn't mixed up with Chrome for Testing of the same version", () => {
    removeReplaced("chromium");
    expect(listInstalled().map((e) => !!e.stealth).sort()).toEqual([false, true]);
    expect(engineFor(159)?.stealth).toBeUndefined();
    expect(stealthInstalled("chromium")?.version).toBe(OWN);
    add("159.0.8154.112-dice.2");
    removeReplaced("chromium");
    expect(listInstalled().filter((e) => e.stealth).map((e) => e.version)).toEqual(["159.0.8154.112-dice.2"]);
  });

  it("the folder in its zip gets the usual name; another Chromium isn't accepted", () => {
    const staging = path.join(userData.dir, "staging");
    fs.mkdirSync(path.join(staging, "some-chromium_x64"), { recursive: true });
    fs.writeFileSync(path.join(staging, "some-chromium_x64", "chrome.exe"), "");
    expect(() => prepareOwnCore(staging)).toThrow(/didn't contain/);
    fs.writeFileSync(path.join(staging, "chrome-win64", "dicelogin-engine.json"), "{}");
    prepareOwnCore(staging);
    expect(fs.existsSync(path.join(staging, "chrome-win64", "chrome.exe"))).toBe(true);
  });
});
