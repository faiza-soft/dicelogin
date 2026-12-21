import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { clearProfileData, markQuick, removeQuickLeftovers } from "./profileClean";

const dirs: string[] = [];
const makeProfile = (files: string[]) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "dl-clean-"));
  dirs.push(dir);
  for (const f of files) {
    const p = path.join(dir, f);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, "x");
  }
  return dir;
};
const exists = (dir: string, f: string) => fs.existsSync(path.join(dir, f));

afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

describe("clear on close", () => {
  const chromeFiles = ["Default/Network/Cookies", "Default/Cache/data_0", "Default/History", "Default/Local Storage/leveldb/1.log", ".dicelogin-cookies"];

  it("cookies: removes the cookie store and the import marker only", () => {
    const dir = makeProfile(chromeFiles);
    clearProfileData(dir, "chromium", "cookies");
    expect(exists(dir, "Default/Network/Cookies")).toBe(false);
    expect(exists(dir, ".dicelogin-cookies")).toBe(false);
    expect(exists(dir, "Default/History")).toBe(true);
    expect(exists(dir, "Default/Local Storage/leveldb/1.log")).toBe(true);
  });

  it("cache: keeps sign-ins", () => {
    const dir = makeProfile(chromeFiles);
    clearProfileData(dir, "chromium", "cache");
    expect(exists(dir, "Default/Cache")).toBe(false);
    expect(exists(dir, "Default/Network/Cookies")).toBe(true);
  });

  it("all: removes the whole profile folder", () => {
    const dir = makeProfile(chromeFiles);
    clearProfileData(dir, "chromium", "all");
    expect(fs.existsSync(dir)).toBe(false);
  });

  it("quick profiles left behind by a crash are deleted, others stay", () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "dl-quick-"));
    for (const name of ["quick", "kept"]) fs.mkdirSync(path.join(root, name, "Default"), { recursive: true });
    markQuick(path.join(root, "quick"));
    expect(removeQuickLeftovers(root)).toBe(1);
    expect(fs.readdirSync(root)).toEqual(["kept"]);
    expect(removeQuickLeftovers(path.join(root, "missing"))).toBe(0);
    fs.rmSync(root, { recursive: true });
  });

  it("firefox cookies and none", () => {
    const dir = makeProfile(["cookies.sqlite", "cookies.sqlite-wal", "places.sqlite", "cache2/entries/a"]);
    expect(clearProfileData(dir, "firefox", "none")).toBe(0);
    clearProfileData(dir, "firefox", "cookies");
    expect(exists(dir, "cookies.sqlite")).toBe(false);
    expect(exists(dir, "places.sqlite")).toBe(true);
  });
});
