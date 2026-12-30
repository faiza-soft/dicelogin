import fs from "fs";
import os from "os";
import path from "path";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
vi.mock("electron", () => ({ app: { getPath: () => "", on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));

import { listInstalled, removeEngine, removeReplaced, setEnginesDir, setOpenPrograms } from "./engines";
import { cftExecutable } from "./platform";

const root = fs.mkdtempSync(path.join(os.tmpdir(), "dl-engines-"));
const exeOf = (version: string) => path.join(root, version, cftExecutable());
const versions = () => listInstalled().map((e) => e.version);

beforeEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
  for (const v of ["159.0.1.9", "159.0.1.10", "158.0.1.1"]) {
    fs.mkdirSync(path.dirname(exeOf(v)), { recursive: true });
    fs.writeFileSync(exeOf(v), "");
  }
  setEnginesDir(root);
  setOpenPrograms(() => []);
});
afterAll(() => fs.rmSync(root, { recursive: true, force: true }));

describe("removing engines", () => {
  it("an update replaces the older build of the same version only", () => {
    removeReplaced("chromium");
    expect(versions()).toEqual(["159.0.1.10", "158.0.1.1"]);
  });

  it("keeps a replaced build while a profile is open in it, and removes it later", () => {
    setOpenPrograms(() => [exeOf("159.0.1.9")]);
    removeReplaced("chromium");
    expect(versions()).toEqual(["159.0.1.10", "159.0.1.9", "158.0.1.1"]);
    expect(() => removeEngine("159.0.1.9")).toThrow(/open profile/);
    setOpenPrograms(() => []);
    removeReplaced("chromium");
    expect(versions()).toEqual(["159.0.1.10", "158.0.1.1"]);
  });
});
