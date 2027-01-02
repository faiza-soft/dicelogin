import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { afterEach, describe, expect, it } from "vitest";
import { createSnapshot, fileSha256, restoreSnapshot } from "./syncArchive";

const dirs: string[] = [];
const tmp = () => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "dl-arch-"));
  dirs.push(d);
  return d;
};
const write = (dir: string, rel: string, data: string | Buffer) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), data);
};
afterEach(() => dirs.splice(0).forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const key = crypto.randomBytes(32).toString("base64");

describe("sync snapshot files", () => {
  it("round-trips Chrome storage and cookies, and replaces what was there", async () => {
    const src = tmp();
    const big = crypto.randomBytes(300_000);
    write(src, "Default/Local Storage/leveldb/000003.log", "site-data");
    write(src, "Default/IndexedDB/https_example.com_0.indexeddb.leveldb/CURRENT", big);
    write(src, "Default/LocalStorage", "site-data-160");
    write(src, "Default/History", "history");
    write(src, "Default/Cache/data_0", "cache-is-skipped");
    write(src, "Default/Preferences", "not-synced");

    const snap = await createSnapshot(src, "chromium", key, '[{"name":"sid"}]');
    expect(snap.sha256).toBe(await fileSha256(snap.file));
    // encrypted: plain text isn't in the file
    expect(fs.readFileSync(snap.file).includes(Buffer.from("site-data"))).toBe(false);

    const dst = tmp();
    write(dst, "Default/Local Storage/leveldb/OLD.log", "stale");
    write(dst, "Default/LocalStorage", "stale");
    write(dst, "Default/LocalStorage-journal", "stale");
    write(dst, "Default/Preferences", "local-prefs");
    const cookies = await restoreSnapshot(snap.file, dst, "chromium", key);
    expect(cookies).toBe('[{"name":"sid"}]');
    expect(fs.readFileSync(path.join(dst, "Default/Local Storage/leveldb/000003.log"), "utf8")).toBe("site-data");
    expect(fs.existsSync(path.join(dst, "Default/Local Storage/leveldb/OLD.log"))).toBe(false);
    // Chrome 160 keeps it in one file; a journal of the replaced one would damage it
    expect(fs.readFileSync(path.join(dst, "Default/LocalStorage"), "utf8")).toBe("site-data-160");
    expect(fs.existsSync(path.join(dst, "Default/LocalStorage-journal"))).toBe(false);
    expect(Buffer.compare(fs.readFileSync(path.join(dst, "Default/IndexedDB/https_example.com_0.indexeddb.leveldb/CURRENT")), big)).toBe(0);
    expect(fs.readFileSync(path.join(dst, "Default/Preferences"), "utf8")).toBe("local-prefs");
    expect(fs.existsSync(path.join(dst, "Default/Cache"))).toBe(false);
    fs.rmSync(path.dirname(snap.file), { recursive: true, force: true });
  });

  it("a wrong key or a damaged file leaves the profile untouched", async () => {
    const src = tmp();
    write(src, "cookies.sqlite", "fx-cookies");
    const snap = await createSnapshot(src, "firefox", key, null);
    const dst = tmp();
    write(dst, "cookies.sqlite", "mine");

    await expect(restoreSnapshot(snap.file, dst, "firefox", crypto.randomBytes(32).toString("base64"))).rejects.toThrow();
    expect(fs.readFileSync(path.join(dst, "cookies.sqlite"), "utf8")).toBe("mine");

    const bytes = fs.readFileSync(snap.file);
    bytes[30] ^= 0xff;
    fs.writeFileSync(snap.file, bytes);
    await expect(restoreSnapshot(snap.file, dst, "firefox", key)).rejects.toThrow();
    expect(fs.readFileSync(path.join(dst, "cookies.sqlite"), "utf8")).toBe("mine");
    fs.rmSync(path.dirname(snap.file), { recursive: true, force: true });
  });

  it("Firefox files travel as files", async () => {
    const src = tmp();
    write(src, "cookies.sqlite", "fx-cookies");
    write(src, "storage/default/https+++example.com/ls/data.sqlite", "ls");
    write(src, "prefs.js", "not synced");
    const snap = await createSnapshot(src, "firefox", key, null);
    const dst = tmp();
    expect(await restoreSnapshot(snap.file, dst, "firefox", key)).toBeNull();
    expect(fs.readFileSync(path.join(dst, "cookies.sqlite"), "utf8")).toBe("fx-cookies");
    expect(fs.readFileSync(path.join(dst, "storage/default/https+++example.com/ls/data.sqlite"), "utf8")).toBe("ls");
    expect(fs.existsSync(path.join(dst, "prefs.js"))).toBe(false);
    fs.rmSync(path.dirname(snap.file), { recursive: true, force: true });
  });
});
