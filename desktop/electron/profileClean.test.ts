import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { cacheSize, clearCache, clearProfileData, markQuick, removeQuickLeftovers, trimProfile } from "./profileClean";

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

  it("clear cache: only cache goes, and says how much", async () => {
    const kept = ["Default/Network/Cookies", "Default/History", "Default/Local Storage/leveldb/1.log", "Default/IndexedDB/a/1.ldb", "Default/Service Worker/CacheStorage/a/1", "Default/Preferences"];
    const cache = ["Default/Cache/Cache_Data/f_1", "Default/Code Cache/js/1", "GPUPersistentCache/1", "component_crx_cache/1", "BrowserMetrics/1.pma"];
    const dir = makeProfile([...kept, ...cache]);
    expect(await cacheSize(dir, "chromium")).toBe(cache.length);
    expect(await clearCache(dir, "chromium")).toBe(cache.length);
    expect(await cacheSize(dir, "chromium")).toBe(0);
    expect(kept.filter((f) => !exists(dir, f))).toEqual([]);

    const fx = makeProfile(["cookies.sqlite", "storage/default/a/ls/data.sqlite", "cache2/entries/a", "startupCache/a"]);
    expect(await clearCache(fx, "firefox")).toBe(2);
    expect(exists(fx, "cookies.sqlite") && exists(fx, "storage/default/a/ls/data.sqlite")).toBe(true);
  });

  it("after a close: leftovers go, the pages' files stay, compiled scripts only go once they're big", async () => {
    const dir = makeProfile(["Default/Cache/Cache_Data/f_1", "Default/Code Cache/js/1", "component_crx_cache/1", "Default/Network/Cookies"]);
    await trimProfile(dir, "chromium");
    expect(exists(dir, "component_crx_cache")).toBe(false);
    expect(exists(dir, "Default/Code Cache/js/1")).toBe(true);
    fs.truncateSync(path.join(dir, "Default/Code Cache/js/1"), 51 * 1024 * 1024);
    await trimProfile(dir, "chromium");
    expect(exists(dir, "Default/Code Cache")).toBe(false);
    expect(exists(dir, "Default/Cache/Cache_Data/f_1") && exists(dir, "Default/Network/Cookies")).toBe(true);
  });

  it("after a close: a DiceFox cache from before the limit goes, one within it stays", async () => {
    const dir = makeProfile(["cookies.sqlite", "cache2/entries/a"]);
    fs.truncateSync(path.join(dir, "cache2/entries/a"), 105 * 1024 * 1024);
    await trimProfile(dir, "firefox");
    expect(exists(dir, "cache2/entries/a")).toBe(true);
    fs.truncateSync(path.join(dir, "cache2/entries/a"), 305 * 1024 * 1024);
    await trimProfile(dir, "firefox");
    expect(exists(dir, "cache2")).toBe(false);
    expect(exists(dir, "cookies.sqlite")).toBe(true);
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
