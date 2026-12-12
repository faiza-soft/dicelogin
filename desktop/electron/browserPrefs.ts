// Browser customization — written into the profile's own browser settings before it opens:
// bookmarks, startup, home page, colour, downloads, cookies / passwords / translate / notifications / pop-ups.
// These are normal browser settings (what a person would set by hand), so a site can't tell them apart.
//
// Bookmarks DiceLogin adds are remembered (dicelogin-bookmarks.json) and replaced on the next open;
// bookmarks the person made in the browser are never touched.
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { sqlite } from "./firefox";

export type Bookmark = { name: string; url: string; folder: string };

export type BrowserPrefs = {
  bookmarks: Bookmark[];
  startup: "pages" | "continue";
  homepage: string | null;
  themeColor: string | null;
  downloadDir: string | null;
  askWhereToSave: boolean;
  thirdPartyCookies: "default" | "block";
  savePasswords: boolean;
  translate: boolean;
  notifications: "ask" | "allow" | "block";
  popups: "block" | "allow";
};

const isWeb = (u: unknown): u is string => {
  try {
    return typeof u === "string" && ["http:", "https:"].includes(new URL(u).protocol);
  } catch {
    return false;
  }
};

/** The stored settings, checked again here (they come from the window) — anything odd falls back to the default */
export const readPrefs = (raw: unknown): BrowserPrefs | null => {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const pick = <T extends string>(v: unknown, allowed: readonly T[], d: T): T => (allowed.includes(v as T) ? (v as T) : d);
  return {
    bookmarks: (Array.isArray(r.bookmarks) ? r.bookmarks : [])
      .filter((b): b is Record<string, unknown> => !!b && typeof b === "object" && isWeb((b as Record<string, unknown>).url))
      .slice(0, 500)
      .map((b) => ({
        name: String(b.name ?? "").slice(0, 200),
        url: String(b.url),
        folder: String(b.folder ?? "").slice(0, 100),
      })),
    startup: pick(r.startup, ["pages", "continue"] as const, "pages"),
    homepage: isWeb(r.homepage) ? r.homepage : null,
    themeColor: typeof r.themeColor === "string" && /^#[0-9a-fA-F]{6}$/.test(r.themeColor) ? r.themeColor : null,
    // a full path: D:\… on Windows, /… on macOS and Linux
    downloadDir: typeof r.downloadDir === "string" && /^([a-zA-Z]:[\\/]|\/)/.test(r.downloadDir) ? r.downloadDir : null,
    askWhereToSave: r.askWhereToSave === true,
    thirdPartyCookies: pick(r.thirdPartyCookies, ["default", "block"] as const, "default"),
    savePasswords: r.savePasswords !== false,
    translate: r.translate !== false,
    notifications: pick(r.notifications, ["ask", "allow", "block"] as const, "ask"),
    popups: pick(r.popups, ["block", "allow"] as const, "block"),
  };
};

/** The download folder, created if its drive exists; null if it can't be used on this computer */
const usableDownloadDir = (dir: string | null) => {
  if (!dir) return null;
  try {
    if (!fs.existsSync(path.parse(dir).root)) return null;
    fs.mkdirSync(dir, { recursive: true });
    return dir;
  } catch {
    return null;
  }
};

// ─── Chrome ──────────────────────────────────────────────────

/** "#1a73e8" → Chrome's stored colour (opaque ARGB as a signed 32-bit number) */
export const chromeColor = (hex: string) => (0xff000000 | parseInt(hex.slice(1), 16)) | 0;

/** Chrome's time: microseconds since 1601-01-01, as a string */
const chromeTime = (ms = Date.now()) => String((ms + 11644473600000) * 1000);

const setPath = (obj: Record<string, unknown>, dotted: string, value: unknown) => {
  const keys = dotted.split(".");
  let o = obj;
  for (const k of keys.slice(0, -1)) {
    if (!o[k] || typeof o[k] !== "object") o[k] = {};
    o = o[k] as Record<string, unknown>;
  }
  if (value === undefined) delete o[keys[keys.length - 1]];
  else o[keys[keys.length - 1]] = value;
};

/** Preferences keys for these settings (dotted path → value; undefined = remove, back to Chrome's default) */
export const chromePrefValues = (p: BrowserPrefs, downloadDir: string | null): [string, unknown][] => [
  ["download.default_directory", downloadDir ?? undefined],
  ["savefile.default_directory", downloadDir ?? undefined],
  ["download.prompt_for_download", p.askWhereToSave],
  ["profile.block_third_party_cookies", p.thirdPartyCookies === "block"],
  ["profile.cookie_controls_mode", p.thirdPartyCookies === "block" ? 1 : 0],
  ["credentials_enable_service", p.savePasswords],
  ["profile.password_manager_enabled", p.savePasswords],
  ["translate.enabled", p.translate],
  ["profile.default_content_setting_values.notifications", p.notifications === "allow" ? 1 : p.notifications === "block" ? 2 : undefined],
  ["profile.default_content_setting_values.popups", p.popups === "allow" ? 1 : undefined],
  ["browser.theme.user_color", p.themeColor ? chromeColor(p.themeColor) : undefined],
  ["browser.theme.color_variant", p.themeColor ? 1 : undefined],
  ["bookmark_bar.show_on_all_tabs", p.bookmarks.length ? true : undefined],
];

// Chrome's fixed ids for the three bookmark roots
const ROOT_GUIDS = {
  bookmark_bar: "0bc5d13f-2cba-5d74-951f-3f233fe6c908",
  other: "82b081ec-3dd3-529c-8475-ab6c344590dd",
  synced: "4cf2e351-0e85-532b-bb37-df045d8f8d0f",
};
const ROOT_NAMES = { bookmark_bar: "Bookmarks bar", other: "Other bookmarks", synced: "Mobile bookmarks" };

type ChromeNode = {
  id: string;
  guid: string;
  name: string;
  type: "url" | "folder";
  url?: string;
  date_added: string;
  date_last_used?: string;
  date_modified?: string;
  children?: ChromeNode[];
};

const MANAGED_FILE = "dicelogin-bookmarks.json";

const readManaged = (dir: string): string[] => {
  try {
    const list = JSON.parse(fs.readFileSync(path.join(dir, MANAGED_FILE), "utf8"));
    return Array.isArray(list) ? list.filter((g) => typeof g === "string") : [];
  } catch {
    return [];
  }
};

/** Replace DiceLogin's bookmarks in Chrome's Bookmarks file, leaving the person's own ones */
export const writeChromeBookmarks = (profileDir: string, bookmarks: Bookmark[]) => {
  const defaultDir = path.join(profileDir, "Default");
  const file = path.join(defaultDir, "Bookmarks");
  const managed = new Set(readManaged(profileDir));
  if (!bookmarks.length && !managed.size) return;

  let data: { roots: Record<string, ChromeNode>; version: number; checksum?: string };
  try {
    data = JSON.parse(fs.readFileSync(file, "utf8"));
    if (!data.roots?.bookmark_bar) throw new Error("no roots");
  } catch {
    const now = chromeTime();
    data = {
      version: 1,
      roots: Object.fromEntries(
        (["bookmark_bar", "other", "synced"] as const).map((k, i) => [
          k,
          { id: String(i + 1), guid: ROOT_GUIDS[k], name: ROOT_NAMES[k], type: "folder", date_added: now, date_modified: "0", children: [] },
        ]),
      ),
    };
  }

  // drop what DiceLogin added last time (and its folders, if they're left empty)
  const prune = (nodes: ChromeNode[]): ChromeNode[] =>
    nodes
      .filter((n) => !(managed.has(n.guid) && n.type === "url"))
      .map((n) => (n.children ? { ...n, children: prune(n.children) } : n))
      .filter((n) => !(managed.has(n.guid) && n.type === "folder" && !n.children?.length));
  for (const root of Object.values(data.roots)) root.children = prune(root.children ?? []);

  let nextId = 1;
  const walk = (n: ChromeNode) => {
    nextId = Math.max(nextId, Number(n.id) + 1 || 0);
    n.children?.forEach(walk);
  };
  Object.values(data.roots).forEach(walk);

  const now = chromeTime();
  const added: string[] = [];
  const node = (b: Bookmark): ChromeNode => {
    const guid = crypto.randomUUID();
    added.push(guid);
    return { id: String(nextId++), guid, name: b.name || b.url, type: "url", url: b.url, date_added: now, date_last_used: "0" };
  };
  const bar = data.roots.bookmark_bar;
  bar.children ??= [];
  for (const b of bookmarks.filter((x) => !x.folder)) bar.children.push(node(b));
  const folders = [...new Set(bookmarks.filter((x) => x.folder).map((x) => x.folder))];
  for (const name of folders) {
    let folder = bar.children.find((c) => c.type === "folder" && c.name === name && managed.has(c.guid));
    if (!folder) {
      const guid = crypto.randomUUID();
      added.push(guid);
      folder = { id: String(nextId++), guid, name, type: "folder", date_added: now, date_modified: now, children: [] };
      bar.children.push(folder);
    } else added.push(folder.guid);
    for (const b of bookmarks.filter((x) => x.folder === name)) folder.children!.push(node(b));
  }

  // Chrome re-computes the checksum; an old one would only flag the file as edited
  delete data.checksum;
  fs.mkdirSync(defaultDir, { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 3), "utf8");
  fs.writeFileSync(path.join(profileDir, MANAGED_FILE), JSON.stringify(added));
};

/** Everything for Chrome; returns extra command-line switches */
export const applyChromePrefs = (profileDir: string, raw: unknown): string[] => {
  const p = readPrefs(raw);
  const file = path.join(profileDir, "Default", "Preferences");
  if (!p) {
    // settings removed: take DiceLogin's bookmarks away too
    if (readManaged(profileDir).length) writeChromeBookmarks(profileDir, []);
    return [];
  }
  let prefs: Record<string, unknown> = {};
  try {
    prefs = JSON.parse(fs.readFileSync(file, "utf8")) as Record<string, unknown>;
  } catch {
    /* first open */
  }
  for (const [k, v] of chromePrefValues(p, usableDownloadDir(p.downloadDir))) setPath(prefs, k, v);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(prefs), "utf8");
  writeChromeBookmarks(profileDir, p.bookmarks);
  // the start page and home page are protected settings in Chrome — passed on the command line instead
  return p.startup === "continue" ? ["--restore-last-session"] : [];
};

// ─── Firefox ─────────────────────────────────────────────────

/** user.js prefs for these settings */
export const firefoxPrefValues = (p: BrowserPrefs, downloadDir: string | null): [string, string | number | boolean][] => [
  ["browser.startup.page", p.startup === "continue" ? 3 : 1],
  ...(p.homepage ? ([["browser.startup.homepage", p.homepage]] as [string, string][]) : []),
  ...(downloadDir
    ? ([
        ["browser.download.dir", downloadDir],
        ["browser.download.folderList", 2],
      ] as [string, string | number][])
    : []),
  ["browser.download.useDownloadDir", !p.askWhereToSave],
  ["network.cookie.cookieBehavior", p.thirdPartyCookies === "block" ? 1 : 5],
  ["signon.rememberSignons", p.savePasswords],
  ["browser.translations.enable", p.translate],
  ["permissions.default.desktop-notification", p.notifications === "allow" ? 1 : p.notifications === "block" ? 2 : 0],
  ["dom.disable_open_during_load", p.popups === "block"],
  ...(p.bookmarks.length ? ([["browser.toolbars.bookmarks.visibility", "always"]] as [string, string][]) : []),
];

// Firefox's URL hash (mozilla::HashString on the URL, plus a hash of its scheme) — places.sqlite needs it
const GOLDEN = 0x9e3779b9;
const hashString = (s: string) => {
  let h = 0;
  for (const ch of Buffer.from(s, "utf8")) {
    h = Math.imul(((h << 5) | (h >>> 27)) ^ ch, GOLDEN) >>> 0;
  }
  return h >>> 0;
};
export const firefoxUrlHash = (url: string) => {
  const prefix = url.slice(0, Math.max(0, url.indexOf(":")));
  return BigInt(hashString(prefix) & 0xffff) * BigInt(2 ** 32) + BigInt(hashString(url));
};

const fxGuid = () => crypto.randomBytes(9).toString("base64url").slice(0, 12);
const FX_FOLDER_GUID = "diceloginbm1"; // DiceLogin's own folder lives under the toolbar
const FX_IMPORTED_FILE = "dicelogin-imported-bookmarks.json";

/**
 * Bookmarks in Firefox's places.sqlite (only while Firefox is closed). On a brand-new profile the
 * database doesn't exist yet — then a bookmarks.html is imported on first start.
 */
export const writeFirefoxBookmarks = (dir: string, bookmarks: Bookmark[]): [string, string | boolean][] => {
  const dbFile = path.join(dir, "places.sqlite");
  // a database Firefox never finished setting up (closed right after its first start) counts as new
  let empty = false;
  const ready = (() => {
    if (!fs.existsSync(dbFile)) return false;
    const db = new (sqlite().DatabaseSync)(dbFile);
    try {
      empty = !(db.prepare("SELECT 1 FROM sqlite_master LIMIT 1").get());
      return !!db.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'moz_bookmarks'").get();
    } catch {
      return false;
    } finally {
      db.close();
    }
  })();
  // …and one with no tables at all holds nothing: delete it, so Firefox makes it again from the start
  // instead of opening the half-made file (seen on Windows CI: then it didn't set it up at all)
  if (empty) {
    for (const f of [dbFile, `${dbFile}-wal`, `${dbFile}-shm`, `${dbFile}-journal`]) {
      try {
        fs.rmSync(f, { force: true });
      } catch {
        /* still held — Firefox handles it */
      }
    }
  }
  if (!ready) {
    if (!bookmarks.length) return [];
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");
    const items = (list: Bookmark[]) => list.map((b) => `<DT><A HREF="${esc(b.url)}">${esc(b.name || b.url)}</A>`).join("\n");
    const folders = [...new Set(bookmarks.filter((b) => b.folder).map((b) => b.folder))];
    const html = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
<DT><H3 PERSONAL_TOOLBAR_FOLDER="true">Bookmarks Toolbar</H3>
<DL><p>
${items(bookmarks.filter((b) => !b.folder))}
${folders.map((f) => `<DT><H3>${esc(f)}</H3>\n<DL><p>\n${items(bookmarks.filter((b) => b.folder === f))}\n</DL><p>`).join("\n")}
</DL><p>
</DL>`;
    const htmlFile = path.join(dir, "dicelogin-bookmarks.html");
    fs.writeFileSync(htmlFile, html, "utf8");
    // Firefox gives imported bookmarks its own ids — remember them, so the next open can replace them
    fs.writeFileSync(path.join(dir, FX_IMPORTED_FILE), JSON.stringify({ bookmarks: bookmarks.map((b) => ({ url: b.url, title: b.name || b.url })), folders }));
    return [
      ["browser.places.importBookmarksHTML", true],
      ["browser.bookmarks.file", htmlFile],
    ];
  }

  const { DatabaseSync } = sqlite();
  const db = new DatabaseSync(dbFile);
  try {
    db.exec("BEGIN");
    const toolbar = db.prepare("SELECT id FROM moz_bookmarks WHERE guid = 'toolbar_____'").get() as { id: number } | undefined;
    if (!toolbar) throw new Error("Firefox's bookmarks toolbar wasn't found.");
    // take away DiceLogin's previous bookmarks (everything inside its folders)
    const old = db.prepare("SELECT id FROM moz_bookmarks WHERE guid = ? OR (guid LIKE 'dicelgn%' AND type = 2)").all(FX_FOLDER_GUID) as { id: number }[];
    for (const f of old) {
      const kids = db.prepare("SELECT id, fk FROM moz_bookmarks WHERE parent = ?").all(f.id) as { id: number; fk: number | null }[];
      for (const k of kids) {
        db.prepare("DELETE FROM moz_bookmarks WHERE id = ?").run(k.id);
        if (k.fk) db.prepare("UPDATE moz_places SET foreign_count = MAX(foreign_count - 1, 0) WHERE id = ?").run(k.fk);
      }
      db.prepare("DELETE FROM moz_bookmarks WHERE id = ?").run(f.id);
    }
    // what the first-open import added (Firefox's ids), found by address and title
    const importedFile = path.join(dir, FX_IMPORTED_FILE);
    let imported: { bookmarks: { url: string; title: string }[]; folders: string[] } | null = null;
    try {
      imported = JSON.parse(fs.readFileSync(importedFile, "utf8"));
    } catch {
      imported = null;
    }
    if (imported) {
      for (const b of imported.bookmarks ?? []) {
        const rows = db
          .prepare(
            "SELECT b.id AS id, b.fk AS fk FROM moz_bookmarks b JOIN moz_places p ON p.id = b.fk WHERE b.type = 1 AND p.url_hash = ? AND p.url = ? AND b.title = ?",
          )
          .all(firefoxUrlHash(b.url), b.url, b.title) as { id: number; fk: number }[];
        for (const r of rows) {
          db.prepare("DELETE FROM moz_bookmarks WHERE id = ?").run(r.id);
          db.prepare("UPDATE moz_places SET foreign_count = MAX(foreign_count - 1, 0) WHERE id = ?").run(r.fk);
        }
      }
      for (const name of imported.folders ?? []) {
        db.prepare("DELETE FROM moz_bookmarks WHERE type = 2 AND parent = ? AND title = ? AND NOT EXISTS (SELECT 1 FROM moz_bookmarks c WHERE c.parent = moz_bookmarks.id)").run(
          toolbar.id,
          name,
        );
      }
    }
    const loose = db.prepare("SELECT id, fk FROM moz_bookmarks WHERE guid LIKE 'dicelgnu%'").all() as { id: number; fk: number | null }[];
    for (const k of loose) {
      db.prepare("DELETE FROM moz_bookmarks WHERE id = ?").run(k.id);
      if (k.fk) db.prepare("UPDATE moz_places SET foreign_count = MAX(foreign_count - 1, 0) WHERE id = ?").run(k.fk);
    }

    const now = Date.now() * 1000;
    const nextPos = (parent: number) =>
      ((db.prepare("SELECT COALESCE(MAX(position), -1) + 1 AS p FROM moz_bookmarks WHERE parent = ?").get(parent) as { p: number }).p);
    const placeId = (url: string, title: string) => {
      const found = db.prepare("SELECT id FROM moz_places WHERE url_hash = ? AND url = ?").get(firefoxUrlHash(url), url) as { id: number } | undefined;
      if (found) {
        db.prepare("UPDATE moz_places SET foreign_count = foreign_count + 1 WHERE id = ?").run(found.id);
        return found.id;
      }
      const u = new URL(url);
      const host = u.host; // with the port, like Firefox
      const rev = u.hostname.split("").reverse().join("") + ".";
      // Firefox's own triggers fill moz_origins while it runs — here it's closed, so by hand
      const prefix = `${u.protocol}//`;
      db.prepare("INSERT OR IGNORE INTO moz_origins (prefix, host, frecency) VALUES (?, ?, 0)").run(prefix, host);
      const origin = db.prepare("SELECT id FROM moz_origins WHERE prefix = ? AND host = ?").get(prefix, host) as { id: number } | undefined;
      db.prepare(
        "INSERT INTO moz_places (url, title, rev_host, visit_count, hidden, typed, frecency, guid, foreign_count, url_hash, origin_id) VALUES (?, ?, ?, 0, 0, 0, -1, ?, 1, ?, ?)",
      ).run(url, title, rev, fxGuid(), firefoxUrlHash(url), origin?.id ?? null);
      return (db.prepare("SELECT last_insert_rowid() AS id").get() as { id: number }).id;
    };
    const addUrl = (parent: number, b: Bookmark, guidPrefix: string) => {
      const fk = placeId(b.url, b.name || b.url);
      db.prepare(
        "INSERT INTO moz_bookmarks (type, fk, parent, position, title, dateAdded, lastModified, guid, syncStatus, syncChangeCounter) VALUES (1, ?, ?, ?, ?, ?, ?, ?, 1, 1)",
      ).run(fk, parent, nextPos(parent), b.name || b.url, now, now, (guidPrefix + fxGuid()).slice(0, 12));
    };
    const addFolder = (name: string, guid: string) => {
      db.prepare(
        "INSERT INTO moz_bookmarks (type, fk, parent, position, title, dateAdded, lastModified, guid, syncStatus, syncChangeCounter) VALUES (2, NULL, ?, ?, ?, ?, ?, ?, 1, 1)",
      ).run(toolbar.id, nextPos(toolbar.id), name, now, now, guid);
      return (db.prepare("SELECT last_insert_rowid() AS id").get() as { id: number }).id;
    };

    for (const b of bookmarks.filter((x) => !x.folder)) addUrl(toolbar.id, b, "dicelgnu");
    const folders = [...new Set(bookmarks.filter((x) => x.folder).map((x) => x.folder))];
    folders.forEach((name, i) => {
      const id = addFolder(name, i === 0 ? FX_FOLDER_GUID : ("dicelgn" + fxGuid()).slice(0, 12));
      for (const b of bookmarks.filter((x) => x.folder === name)) addUrl(id, b, "dicelgnb");
    });
    db.exec("COMMIT");
    if (imported) fs.rmSync(importedFile, { force: true });
  } catch (err) {
    try {
      db.exec("ROLLBACK");
    } catch {
      /* nothing to undo */
    }
    throw err;
  } finally {
    db.close();
  }
  return [];
};

/** Everything for Firefox: prefs for user.js (bookmarks are written now) */
export const applyFirefoxPrefs = (dir: string, raw: unknown): [string, string | number | boolean][] => {
  const p = readPrefs(raw);
  if (!p) {
    try {
      writeFirefoxBookmarks(dir, []);
    } catch {
      /* no database yet */
    }
    return [];
  }
  const importPrefs = writeFirefoxBookmarks(dir, p.bookmarks);
  return [...firefoxPrefValues(p, usableDownloadDir(p.downloadDir)), ...importPrefs];
};
