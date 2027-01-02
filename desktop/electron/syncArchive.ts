// Cloud sync snapshot file: the profile's browser data (cookies, site storage, history …), packed and encrypted
// on this computer. The server never sees the content.
//
//   file  = "DLS1" | iv (12) | AES-256-GCM( gzip( entries ) ) | tag (16)
//   entry = u32 nameLength | name (utf8, "/" separators) | u32 sizeHigh | u32 sizeLow | bytes
//
// Chrome encrypts its cookie file with a key tied to the Windows user, so Chrome cookies travel as JSON
// (entry "__dicelogin/cookies.json", read through DevTools) and are written back the same way.
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { pipeline } from "stream/promises";
import { PassThrough, Readable, Transform, Writable } from "stream";
import zlib from "zlib";

export type Engine = "chromium" | "firefox";
export const COOKIES_ENTRY = "__dicelogin/cookies.json";
const MAGIC = Buffer.from("DLS1");
const MAX_FILE = 300 * 1024 * 1024;

/** What travels between computers (relative to the profile folder) */
export const SYNCED: Record<Engine, string[]> = {
  chromium: [
    "Default/Local Storage",
    "Default/IndexedDB",
    "Default/Session Storage",
    // from Chrome 160 on: one database file each, where there was a folder
    "Default/LocalStorage",
    "Default/LocalStorage-journal",
    "Default/LocalStorage-wal",
    "Default/SessionStorage",
    "Default/SessionStorage-journal",
    "Default/SessionStorage-wal",
    "Default/Local Extension Settings",
    "Default/Sync Extension Settings",
    "Default/Bookmarks",
    "Default/History",
  ],
  firefox: [
    "cookies.sqlite",
    "cookies.sqlite-wal",
    "webappsstore.sqlite",
    "storage/default",
    "places.sqlite",
    "places.sqlite-wal",
    "favicons.sqlite",
    "permissions.sqlite",
    "content-prefs.sqlite",
  ],
};

// caches inside synced folders are rebuilt by the browser — skip them
const SKIP = /(^|\/)(cache|Cache|Code Cache|GPUCache|LOCK|\.parentlock|lock)(\/|$)/;

/** Every synced file that exists: [relative path, absolute path, size] */
export const listFiles = (dir: string, engine: Engine) => {
  const out: { rel: string; abs: string; size: number }[] = [];
  const walk = (rel: string) => {
    const abs = path.join(dir, rel);
    let st: fs.Stats;
    try {
      st = fs.statSync(abs);
    } catch {
      return;
    }
    if (SKIP.test(rel)) return;
    if (st.isDirectory()) {
      for (const name of fs.readdirSync(abs)) walk(`${rel}/${name}`);
    } else if (st.isFile() && st.size <= MAX_FILE) {
      out.push({ rel, abs, size: st.size });
    }
  };
  for (const p of SYNCED[engine]) walk(p);
  return out;
};

const u32 = (n: number) => {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n >>> 0);
  return b;
};

const header = (name: string, size: number) => {
  const nameBuf = Buffer.from(name, "utf8");
  return Buffer.concat([u32(nameBuf.length), nameBuf, u32(Math.floor(size / 2 ** 32)), u32(size % 2 ** 32)]);
};

async function* entries(files: { rel: string; abs: string; size: number }[], extra: { name: string; data: Buffer }[]) {
  for (const e of extra) {
    yield header(e.name, e.data.length);
    yield e.data;
  }
  for (const f of files) {
    // the file may have changed size since listing — read it whole and use the real length
    let data: Buffer;
    try {
      data = await fs.promises.readFile(f.abs);
    } catch {
      continue;
    }
    yield header(f.rel, data.length);
    yield data;
  }
}

/** Pack + encrypt a closed profile's data. Returns a temp file (caller uploads and deletes it). */
export const createSnapshot = async (dir: string, engine: Engine, keyB64: string, cookiesJson: string | null) => {
  const key = Buffer.from(keyB64, "base64");
  if (key.length !== 32) throw new Error("Bad sync key.");
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "dl-snap-")), "snapshot.bin");
  const hash = crypto.createHash("sha256");

  const out = fs.createWriteStream(file);
  const tee = new Transform({
    transform(chunk, _enc, cb) {
      hash.update(chunk);
      cb(null, chunk);
    },
  });
  // MAGIC + iv first
  const prefix = Buffer.concat([MAGIC, iv]);
  hash.update(prefix);
  out.write(prefix);

  const extra = cookiesJson !== null ? [{ name: COOKIES_ENTRY, data: Buffer.from(cookiesJson, "utf8") }] : [];
  await pipeline(Readable.from(entries(listFiles(dir, engine), extra)), zlib.createGzip({ level: 6 }), cipher, tee, out, { end: false });
  const tag = cipher.getAuthTag();
  hash.update(tag);
  await new Promise<void>((resolve, reject) => out.end(tag, (err?: Error | null) => (err ? reject(err) : resolve())));
  const size = fs.statSync(file).size;
  return { file, size, sha256: hash.digest("hex") };
};

/** Parse the decrypted+gunzipped entry stream */
class EntryReader extends Writable {
  private buf = Buffer.alloc(0);
  private current: { name: string; left: number; chunks: Buffer[] } | null = null;
  constructor(private onEntry: (name: string, data: Buffer) => void) {
    super();
  }
  _write(chunk: Buffer, _enc: string, cb: (err?: Error | null) => void) {
    try {
      this.buf = Buffer.concat([this.buf, chunk]);
      for (;;) {
        if (!this.current) {
          if (this.buf.length < 4) break;
          const nameLen = this.buf.readUInt32BE(0);
          if (nameLen > 4096) throw new Error("Damaged backup.");
          if (this.buf.length < 4 + nameLen + 8) break;
          const name = this.buf.subarray(4, 4 + nameLen).toString("utf8");
          const size = this.buf.readUInt32BE(4 + nameLen) * 2 ** 32 + this.buf.readUInt32BE(8 + nameLen);
          this.buf = this.buf.subarray(12 + nameLen);
          this.current = { name, left: size, chunks: [] };
        }
        const take = Math.min(this.current.left, this.buf.length);
        if (take > 0) {
          this.current.chunks.push(this.buf.subarray(0, take));
          this.buf = this.buf.subarray(take);
          this.current.left -= take;
        }
        if (this.current.left > 0) break;
        this.onEntry(this.current.name, Buffer.concat(this.current.chunks));
        this.current = null;
      }
      cb();
    } catch (err) {
      cb(err as Error);
    }
  }
  _final(cb: (err?: Error | null) => void) {
    cb(this.current || this.buf.length ? new Error("Damaged backup (cut short).") : null);
  }
}

/**
 * Decrypt and unpack a snapshot file into a closed profile folder. The synced paths are replaced
 * as a whole. Returns the Chrome cookie JSON (or null) — the launcher writes it back over DevTools.
 */
export const restoreSnapshot = async (file: string, dir: string, engine: Engine, keyB64: string) => {
  const key = Buffer.from(keyB64, "base64");
  const size = fs.statSync(file).size;
  if (size < MAGIC.length + 12 + 16) throw new Error("Damaged backup.");
  const fd = fs.openSync(file, "r");
  const head = Buffer.alloc(16);
  const tag = Buffer.alloc(16);
  fs.readSync(fd, head, 0, 16, 0);
  fs.readSync(fd, tag, 0, 16, size - 16);
  fs.closeSync(fd);
  if (!head.subarray(0, 4).equals(MAGIC)) throw new Error("This isn't a DiceLogin backup.");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, head.subarray(4, 16));
  decipher.setAuthTag(tag);

  // unpack into a staging folder first: a wrong key or damaged file must not touch the profile
  const staging = fs.mkdtempSync(path.join(os.tmpdir(), "dl-restore-"));
  let cookies: string | null = null;
  try {
    const writer = new EntryReader((name, data) => {
      if (name === COOKIES_ENTRY) {
        cookies = data.toString("utf8");
        return;
      }
      const rel = name.replace(/\\/g, "/");
      if (rel.includes("..") || path.isAbsolute(rel) || !SYNCED[engine].some((p) => rel === p || rel.startsWith(`${p}/`))) return;
      const target = path.join(staging, rel);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, data);
    });
    await pipeline(fs.createReadStream(file, { start: 16, end: size - 17 }), decipher, zlib.createGunzip(), writer);

    // swap in
    fs.mkdirSync(dir, { recursive: true });
    for (const p of SYNCED[engine]) {
      fs.rmSync(path.join(dir, p), { recursive: true, force: true, maxRetries: 3, retryDelay: 200 });
      const from = path.join(staging, p);
      if (fs.existsSync(from)) {
        fs.mkdirSync(path.dirname(path.join(dir, p)), { recursive: true });
        fs.cpSync(from, path.join(dir, p), { recursive: true });
      }
    }
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
  return cookies as string | null;
};

/** sha256 of a file (verify a download) */
export const fileSha256 = async (file: string) => {
  const hash = crypto.createHash("sha256");
  await pipeline(fs.createReadStream(file), new PassThrough().on("data", (c: Buffer) => hash.update(c)));
  return hash.digest("hex");
};
