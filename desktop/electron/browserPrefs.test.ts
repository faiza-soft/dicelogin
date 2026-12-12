import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { applyChromePrefs, chromeColor, firefoxPrefValues, readPrefs, writeChromeBookmarks, writeFirefoxBookmarks } from "./browserPrefs";

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "dl-prefs-"));
  dirs.push(d);
  return d;
};
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

const base = readPrefs({})!;

describe("readPrefs", () => {
  it("keeps good values and drops bad ones", () => {
    const p = readPrefs({
      bookmarks: [{ name: "ok", url: "https://a.com" }, { name: "bad", url: "javascript:alert(1)" }, "junk"],
      startup: "continue",
      homepage: "file:///c:/x",
      themeColor: "#12ab34",
      downloadDir: "\\\\server\\share",
      notifications: "maybe",
    })!;
    expect(p.bookmarks).toEqual([{ name: "ok", url: "https://a.com", folder: "" }]);
    expect(p.startup).toBe("continue");
    expect(p.homepage).toBeNull();
    expect(p.themeColor).toBe("#12ab34");
    expect(p.downloadDir).toBeNull();
    // macOS / Linux folders are full paths too
    expect(readPrefs({ downloadDir: "/Users/me/Downloads/Shop 1" })!.downloadDir).toBe("/Users/me/Downloads/Shop 1");
    expect(readPrefs({ downloadDir: "relative/folder" })!.downloadDir).toBeNull();
    expect(p.notifications).toBe("ask");
    expect(readPrefs(null)).toBeNull();
  });
});

describe("Chrome", () => {
  it("colour is stored as signed ARGB", () => {
    expect(chromeColor("#000000")).toBe(-16777216);
    expect(chromeColor("#ffffff")).toBe(-1);
    expect(chromeColor("#1a73e8")).toBe((0xff1a73e8 | 0));
  });

  it("writes settings into Preferences and keeps the other ones", () => {
    const dir = tmp();
    fs.mkdirSync(path.join(dir, "Default"));
    fs.writeFileSync(path.join(dir, "Default", "Preferences"), JSON.stringify({ enable_do_not_track: true, profile: { name: "x" } }));
    const args = applyChromePrefs(dir, { ...base, startup: "continue", thirdPartyCookies: "block", savePasswords: false, notifications: "block", popups: "allow", themeColor: "#ff0000" });
    expect(args).toEqual(["--restore-last-session"]);
    const prefs = JSON.parse(fs.readFileSync(path.join(dir, "Default", "Preferences"), "utf8"));
    expect(prefs.enable_do_not_track).toBe(true);
    expect(prefs.profile).toMatchObject({ name: "x", block_third_party_cookies: true, cookie_controls_mode: 1, password_manager_enabled: false });
    expect(prefs.profile.default_content_setting_values).toEqual({ notifications: 2, popups: 1 });
    expect(prefs.credentials_enable_service).toBe(false);
    expect(prefs.browser.theme.user_color).toBe(chromeColor("#ff0000"));

    // back to defaults: DiceLogin's values are removed
    applyChromePrefs(dir, base);
    const again = JSON.parse(fs.readFileSync(path.join(dir, "Default", "Preferences"), "utf8"));
    expect(again.profile.default_content_setting_values).toEqual({});
    expect(again.browser.theme).toEqual({});
  });

  it("bookmarks: DiceLogin's are replaced on every open, the person's own stay", () => {
    const dir = tmp();
    writeChromeBookmarks(dir, [
      { name: "Shop", url: "https://shop.example.com/", folder: "" },
      { name: "Mail", url: "https://mail.example.com/", folder: "Work" },
    ]);
    const file = path.join(dir, "Default", "Bookmarks");
    const data = JSON.parse(fs.readFileSync(file, "utf8"));
    // the person adds one of their own
    data.roots.bookmark_bar.children.push({ id: "99", guid: "11111111-1111-4111-8111-111111111111", name: "Mine", type: "url", url: "https://mine.example.com/", date_added: "1" });
    fs.writeFileSync(file, JSON.stringify(data));

    writeChromeBookmarks(dir, [{ name: "Shop 2", url: "https://shop2.example.com/", folder: "Work" }]);
    const after = JSON.parse(fs.readFileSync(file, "utf8"));
    const bar = after.roots.bookmark_bar.children;
    expect(bar.map((n: { name: string }) => n.name)).toEqual(["Mine", "Work"]);
    expect(bar[1].children.map((n: { url: string }) => n.url)).toEqual(["https://shop2.example.com/"]);
    const ids = JSON.stringify(after).match(/"id":"\d+"/g)!;
    expect(new Set(ids).size).toBe(ids.length);
    expect(after.checksum).toBeUndefined();

    writeChromeBookmarks(dir, []);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).roots.bookmark_bar.children.map((n: { name: string }) => n.name)).toEqual(["Mine"]);
  });
});

describe("Firefox", () => {
  it("prefs", () => {
    const v = Object.fromEntries(firefoxPrefValues({ ...base, startup: "continue", homepage: "https://h.example", notifications: "allow", popups: "allow" }, "D:\\Dl"));
    expect(v).toMatchObject({
      "browser.startup.page": 3,
      "browser.startup.homepage": "https://h.example",
      "browser.download.dir": "D:\\Dl",
      "browser.download.folderList": 2,
      "permissions.default.desktop-notification": 1,
      "dom.disable_open_during_load": false,
      "network.cookie.cookieBehavior": 5,
    });
  });

  it("a database Firefox never finished (no bookmark tables) is treated as new", () => {
    const dir = tmp();
    const { DatabaseSync } = (process as unknown as { getBuiltinModule: (id: string) => { DatabaseSync: new (f: string) => { exec: (q: string) => void; close: () => void } } }).getBuiltinModule("node:sqlite");
    const db = new DatabaseSync(path.join(dir, "places.sqlite"));
    db.exec("CREATE TABLE moz_meta (key TEXT, value TEXT)");
    db.close();
    const prefs = Object.fromEntries(writeFirefoxBookmarks(dir, [{ name: "A", url: "https://a.example/", folder: "" }]));
    expect(prefs["browser.places.importBookmarksHTML"]).toBe(true);
  });

  it("a half-made database with no tables at all is deleted, so Firefox makes it again", () => {
    const dir = tmp();
    const { DatabaseSync } = (process as unknown as { getBuiltinModule: (id: string) => { DatabaseSync: new (f: string) => { exec: (q: string) => void; close: () => void } } }).getBuiltinModule("node:sqlite");
    const file = path.join(dir, "places.sqlite");
    // what Firefox leaves when it opened the file but never set it up: a header, no tables
    const db = new DatabaseSync(file);
    db.exec("PRAGMA page_size = 32768");
    db.exec("PRAGMA journal_mode = WAL");
    db.close();
    expect(fs.existsSync(file)).toBe(true);
    const prefs = Object.fromEntries(writeFirefoxBookmarks(dir, [{ name: "A", url: "https://a.example/", folder: "" }]));
    expect(prefs["browser.places.importBookmarksHTML"]).toBe(true);
    expect(fs.existsSync(file)).toBe(false);
  });

  it("a database with tables is never deleted", () => {
    const dir = tmp();
    const { DatabaseSync } = (process as unknown as { getBuiltinModule: (id: string) => { DatabaseSync: new (f: string) => { exec: (q: string) => void; close: () => void } } }).getBuiltinModule("node:sqlite");
    const file = path.join(dir, "places.sqlite");
    const db = new DatabaseSync(file);
    db.exec("CREATE TABLE moz_meta (key TEXT, value TEXT)");
    db.close();
    writeFirefoxBookmarks(dir, [{ name: "A", url: "https://a.example/", folder: "" }]);
    expect(fs.existsSync(file)).toBe(true);
  });

  it("a new profile gets a bookmarks.html to import on first start", () => {
    const dir = tmp();
    const prefs = Object.fromEntries(writeFirefoxBookmarks(dir, [{ name: "A & B", url: "https://a.example/?x=1&y=2", folder: "F" }]));
    expect(prefs["browser.places.importBookmarksHTML"]).toBe(true);
    const html = fs.readFileSync(String(prefs["browser.bookmarks.file"]), "utf8");
    expect(html).toContain('HREF="https://a.example/?x=1&amp;y=2"');
    expect(html).toContain("<H3>F</H3>");
  });
});
