// Extension center (desktop) — official store থেকে নামানো, যাচাই, cache, browser-এ বসানো।
// Chrome: Web Store-এর CRX → zip খুলে folder → DevTools pipe-এ Extensions.loadUnpacked
//   (Chrome 137+ "--load-extension" মানে না)। Firefox: addons.mozilla.org-এর signed .xpi →
//   profile-এর extensions/<id>.xpi (Firefox নিজে install করে)।
// শুধু এই দুই store থেকেই নামানো হয়।
import { app } from "electron";
import crypto from "crypto";
import fs from "fs";
import path from "path";
import extractZip from "extract-zip";

export type ExtEngine = "chromium" | "firefox";
export type ExtRef = { storeId: string; name?: string };

const ID_RE: Record<ExtEngine, RegExp> = {
  chromium: /^[a-p]{32}$/,
  firefox: /^[a-z0-9][a-z0-9._-]{1,99}$/i,
};
const MAX_BYTES = 80 * 1024 * 1024;
const REFRESH_AFTER_MS = 7 * 24 * 3600 * 1000; // সপ্তাহে একবার নতুন version

const root = () => path.join(app.getPath("userData"), "extensions");

const download = async (url: string) => {
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) throw new Error(res.status === 404 || res.status === 204 ? "Not found in the store." : `Store answered ${res.status}.`);
  const host = new URL(res.url).hostname;
  // redirect-এর পরেও শুধু Google / Mozilla-র server
  if (!/(\.|^)(google\.com|googleusercontent\.com|gvt1\.com|mozilla\.net|mozilla\.org)$/i.test(host)) {
    throw new Error("Unexpected download location.");
  }
  const buf = Buffer.from(await res.arrayBuffer());
  if (!buf.length) throw new Error("Not found in the store.");
  if (buf.length > MAX_BYTES) throw new Error("The extension is too large.");
  return buf;
};

/** CRX2 / CRX3-এর header বাদ দিয়ে ভেতরের zip */
export const zipFromCrx = (crx: Buffer) => {
  if (crx.subarray(0, 4).toString("latin1") !== "Cr24") {
    if (crx.subarray(0, 2).toString("latin1") === "PK") return crx; // ইতিমধ্যে zip
    throw new Error("Not a Chrome extension package.");
  }
  const version = crx.readUInt32LE(4);
  const start = version === 3 ? 12 + crx.readUInt32LE(8) : 16 + crx.readUInt32LE(8) + crx.readUInt32LE(12);
  return crx.subarray(start);
};

// ─── CRX3 header থেকে store-এর public key ────────────────────
// Web Store zip-এর manifest-এ "key" থাকে না, তাই unpacked load করলে ID বদলে যায়
// (folder path থেকে)। Header-এর key manifest-এ বসালে ID হুবহু store-এর মতো হয় —
// যেসব extension নিজের ID দিয়ে website-এর সাথে কথা বলে সেগুলোর জন্য জরুরি।

const readVarint = (buf: Buffer, pos: number) => {
  let value = 0;
  let shift = 0;
  for (;;) {
    const b = buf[pos++];
    value += (b & 0x7f) * 2 ** shift;
    if (!(b & 0x80)) return { value, pos };
    shift += 7;
  }
};

/** Protobuf message-এর length-delimited field-গুলো (field number → bytes[]) */
const protoFields = (buf: Buffer) => {
  const out = new Map<number, Buffer[]>();
  let pos = 0;
  while (pos < buf.length) {
    const tag = readVarint(buf, pos);
    pos = tag.pos;
    const field = Math.floor(tag.value / 8);
    const wire = tag.value & 7;
    if (wire === 2) {
      const len = readVarint(buf, pos);
      pos = len.pos;
      const bytes = buf.subarray(pos, pos + len.value);
      pos += len.value;
      out.set(field, [...(out.get(field) ?? []), bytes]);
    } else if (wire === 0) {
      pos = readVarint(buf, pos).pos;
    } else {
      break; // এই header-এ অন্য কিছু থাকে না
    }
  }
  return out;
};

/** Extension ID = public key-এর SHA-256-এর প্রথম ১৬ byte, প্রতিটা hex অক্ষর a–p-তে */
export const extensionIdFromKey = (publicKey: Buffer) =>
  [...crypto.createHash("sha256").update(publicKey).digest("hex").slice(0, 32)]
    .map((c) => String.fromCharCode("a".charCodeAt(0) + parseInt(c, 16)))
    .join("");

export const crxPublicKey = (crx: Buffer, storeId: string) => {
  if (crx.subarray(0, 4).toString("latin1") !== "Cr24" || crx.readUInt32LE(4) !== 3) return null;
  const header = crx.subarray(12, 12 + crx.readUInt32LE(8));
  // field 2 = sha256_with_rsa proofs; প্রতিটার field 1 = public key
  for (const proof of protoFields(header).get(2) ?? []) {
    const key = protoFields(proof).get(1)?.[0];
    if (key && extensionIdFromKey(key) === storeId) return key;
  }
  return null;
};

/** A zip entry that is a link (Unix mode in the upper bits) — extensions never need one */
export const isZipSymlink = (externalFileAttributes: number) => ((externalFileAttributes >>> 16) & 0o170000) === 0o120000;

/**
 * Zip খোলা — বাইরে লেখা ("..") extract-zip নিজেই আটকায়; links are refused too: extract-zip writes them as
 * they are, and a link pointing outside followed by a file of the same name could write anywhere on the computer
 */
export const unzipTo = async (zip: Buffer, dir: string) => {
  const tmp = path.join(path.dirname(dir), `.${path.basename(dir)}-${crypto.randomUUID()}.zip`);
  fs.mkdirSync(path.dirname(dir), { recursive: true });
  fs.writeFileSync(tmp, zip);
  try {
    fs.rmSync(dir, { recursive: true, force: true });
    await extractZip(tmp, {
      dir,
      onEntry: (entry) => {
        if (isZipSymlink(entry.externalFileAttributes)) throw new Error(`The extension contains a link (${entry.fileName}) and wasn't added.`);
      },
    });
  } finally {
    fs.rmSync(tmp, { force: true });
  }
};

/** manifest-এর নাম ("__MSG_appName__" হলে default locale থেকে) ও version */
const readManifest = (dir: string) => {
  const manifest = JSON.parse(fs.readFileSync(path.join(dir, "manifest.json"), "utf8").replace(/^﻿/, ""));
  let name: string = String(manifest.name ?? "");
  const msg = name.match(/^__MSG_(.+)__$/);
  if (msg) {
    const locale = manifest.default_locale ?? "en";
    for (const loc of [locale, "en", "en_US"]) {
      try {
        const messages = JSON.parse(fs.readFileSync(path.join(dir, "_locales", loc, "messages.json"), "utf8").replace(/^﻿/, ""));
        const key = Object.keys(messages).find((k) => k.toLowerCase() === msg[1].toLowerCase());
        if (key) {
          name = messages[key].message;
          break;
        }
      } catch {
        /* এই locale নেই */
      }
    }
  }
  const geckoId = manifest.browser_specific_settings?.gecko?.id ?? manifest.applications?.gecko?.id;
  return { name: name.slice(0, 120) || "Extension", version: String(manifest.version ?? ""), geckoId: geckoId ? String(geckoId) : null };
};

type Meta = { version: string; name: string; fetchedAt: number; geckoId?: string | null };

const dirFor = (engine: ExtEngine, storeId: string) => path.join(root(), engine, storeId);
const metaFile = (engine: ExtEngine, storeId: string) => path.join(dirFor(engine, storeId), "meta.json");
const readMeta = (engine: ExtEngine, storeId: string): Meta | null => {
  try {
    return JSON.parse(fs.readFileSync(metaFile(engine, storeId), "utf8"));
  } catch {
    return null;
  }
};

/** Store থেকে নামিয়ে cache-এ রাখা; Chrome: খোলা folder, Firefox: .xpi + তার id */
const fetchToCache = async (engine: ExtEngine, storeId: string, chromeMajor = 146) => {
  if (!ID_RE[engine].test(storeId)) throw new Error("That isn't a valid store id.");
  const base = dirFor(engine, storeId);
  fs.mkdirSync(base, { recursive: true });

  if (engine === "chromium") {
    const crx = await download(
      `https://clients2.google.com/service/update2/crx?response=redirect&prodversion=${chromeMajor}.0.0.0&acceptformat=crx2,crx3&x=id%3D${storeId}%26uc`,
    );
    const unpacked = path.join(base, "unpacked");
    await unzipTo(zipFromCrx(crx), unpacked);
    // store-এর key বসানো → ID store-এর মতোই থাকে
    const key = crxPublicKey(crx, storeId);
    if (key) {
      const file = path.join(unpacked, "manifest.json");
      const manifest = JSON.parse(fs.readFileSync(file, "utf8").replace(/^﻿/, ""));
      if (!manifest.key) {
        manifest.key = key.toString("base64");
        fs.writeFileSync(file, JSON.stringify(manifest, null, 2));
      }
    }
    const m = readManifest(unpacked);
    const meta: Meta = { version: m.version, name: m.name, fetchedAt: Date.now() };
    fs.writeFileSync(metaFile(engine, storeId), JSON.stringify(meta));
    return meta;
  }

  // Firefox: addons.mozilla.org-এর public API → signed .xpi
  const res = await fetch(`https://addons.mozilla.org/api/v5/addons/addon/${encodeURIComponent(storeId)}/`);
  if (!res.ok) throw new Error(res.status === 404 ? "Not found on addons.mozilla.org." : `Add-ons site answered ${res.status}.`);
  const info = (await res.json()) as { guid?: string; current_version?: { version?: string; file?: { url?: string } }; name?: Record<string, string> };
  const fileUrl = info.current_version?.file?.url;
  if (!fileUrl || !info.guid) throw new Error("This add-on has no downloadable version.");
  const xpi = await download(fileUrl);
  fs.writeFileSync(path.join(base, "addon.xpi"), xpi);
  const meta: Meta = {
    version: info.current_version?.version ?? "",
    name: (info.name?.["en-US"] ?? Object.values(info.name ?? {})[0] ?? storeId).slice(0, 120),
    fetchedAt: Date.now(),
    geckoId: info.guid,
  };
  fs.writeFileSync(metaFile(engine, storeId), JSON.stringify(meta));
  return meta;
};

/** "Add extension" — নামিয়ে দেখা (নাম, version) */
export const inspectExtension = (engine: ExtEngine, storeId: string) => fetchToCache(engine, storeId);

/** Cache-এ আছে (আর পুরনো নয়) — নইলে নামানো। নামানো না গেলে পুরনো cache থাকলে সেটাই */
const ensure = async (engine: ExtEngine, storeId: string) => {
  const meta = readMeta(engine, storeId);
  const fresh = meta && Date.now() - meta.fetchedAt < REFRESH_AFTER_MS;
  if (fresh) return meta;
  try {
    return await fetchToCache(engine, storeId);
  } catch (err) {
    if (meta) return meta; // offline — আগেরটা দিয়ে চলা
    throw err;
  }
};

export type Prepared = { storeId: string; name: string; path: string; geckoId?: string | null };

/** Profile খোলার আগে — প্রতিটা extension তৈরি; যেগুলো হলো না সেগুলোর নাম warnings-এ */
export const prepareExtensions = async (engine: ExtEngine, refs: ExtRef[]) => {
  const ready: Prepared[] = [];
  const warnings: string[] = [];
  for (const ref of refs.slice(0, 50)) {
    if (!ID_RE[engine].test(ref.storeId)) continue;
    try {
      const meta = await ensure(engine, ref.storeId);
      const p = engine === "chromium" ? path.join(dirFor(engine, ref.storeId), "unpacked") : path.join(dirFor(engine, ref.storeId), "addon.xpi");
      ready.push({ storeId: ref.storeId, name: meta!.name, path: p, geckoId: meta!.geckoId });
    } catch (err) {
      warnings.push(`Extension ${ref.name ?? ref.storeId} wasn't added: ${(err as Error).message}`);
    }
  }
  return { ready, warnings };
};

/** Firefox profile-এ: আমাদের বসানো .xpi-গুলো মেলানো (বাদ গেলে মুছে — Firefox তখন uninstall করে) */
export const syncFirefoxExtensions = (profileDir: string, ready: Prepared[]) => {
  const extDir = path.join(profileDir, "extensions");
  fs.mkdirSync(extDir, { recursive: true });
  const managedFile = path.join(profileDir, ".dicelogin-extensions.json");
  let previous: string[] = [];
  try {
    previous = JSON.parse(fs.readFileSync(managedFile, "utf8"));
  } catch {
    /* প্রথমবার */
  }
  const now: string[] = [];
  for (const e of ready) {
    if (!e.geckoId || !/^[\w.@{}-]+$/.test(e.geckoId)) continue;
    fs.copyFileSync(e.path, path.join(extDir, `${e.geckoId}.xpi`));
    now.push(e.geckoId);
  }
  for (const id of previous) if (!now.includes(id)) fs.rmSync(path.join(extDir, `${id}.xpi`), { force: true });
  fs.writeFileSync(managedFile, JSON.stringify(now));
};
