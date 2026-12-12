import crypto from "crypto";
import fs from "fs";
import path from "path";
import { Readable } from "stream";
import { pipeline } from "stream/promises";
import { presignS3, type S3Config } from "./sigv4.js";

// Where encrypted snapshots live.
//  STORAGE_DRIVER=s3    → any S3-compatible bucket (Cloudflare R2 recommended). The desktop app uploads and
//                         downloads straight to/from the bucket with short-lived signed URLs.
//  STORAGE_DRIVER=local → files on this server under STORAGE_DIR (development, small self-hosted installs);
//                         the URLs point at /api/sync/blob/<signed token>.

const URL_TTL_SECONDS = 15 * 60;

export type Driver = {
  name: "local" | "s3";
  uploadUrl: (key: string) => string;
  downloadUrl: (key: string) => string;
  remove: (key: string) => Promise<void>;
};

// ─── local ───────────────────────────────────────────────────

const secret = () => `${process.env.JWT_SECRET ?? ""}:storage-token`;
const b64url = (v: Buffer | string) => Buffer.from(v).toString("base64url");

/** A capability token: which file, which method, until when — signed so it can't be changed */
export const signBlobToken = (key: string, method: "GET" | "PUT", ttlSeconds = URL_TTL_SECONDS) => {
  const body = b64url(JSON.stringify({ k: key, m: method, e: Math.floor(Date.now() / 1000) + ttlSeconds }));
  const sig = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  return `${body}.${sig}`;
};

export const verifyBlobToken = (token: string, method: "GET" | "PUT") => {
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = crypto.createHmac("sha256", secret()).update(body).digest("base64url");
  if (expected.length !== sig.length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))) return null;
  try {
    const t = JSON.parse(Buffer.from(body, "base64url").toString()) as { k: string; m: string; e: number };
    if (t.m !== method || t.e < Date.now() / 1000) return null;
    return t.k;
  } catch {
    return null;
  }
};

export const localRoot = () => path.resolve(process.env.STORAGE_DIR || path.join(process.cwd(), "storage"));

/** Keys are ours (snapshots/<owner>/<profile>/<id>.bin) — still, never leave the root */
export const localPath = (key: string) => {
  if (!/^[a-z0-9/_.-]+$/i.test(key) || key.includes("..")) throw new Error("Bad storage key");
  const p = path.join(localRoot(), key);
  if (!p.startsWith(localRoot() + path.sep)) throw new Error("Bad storage key");
  return p;
};

const publicApiBase = () => (process.env.PUBLIC_API_URL || `http://localhost:${process.env.PORT || 5000}/api`).replace(/\/$/, "");

const localDriver: Driver = {
  name: "local",
  uploadUrl: (key) => `${publicApiBase()}/sync/blob/${signBlobToken(key, "PUT")}`,
  downloadUrl: (key) => `${publicApiBase()}/sync/blob/${signBlobToken(key, "GET")}`,
  remove: async (key) => {
    await fs.promises.rm(localPath(key), { force: true });
  },
};

// ─── s3 ──────────────────────────────────────────────────────

const s3Config = (): S3Config => {
  const cfg = {
    endpoint: process.env.S3_ENDPOINT ?? "",
    region: process.env.S3_REGION || "auto",
    bucket: process.env.S3_BUCKET ?? "",
    accessKeyId: process.env.S3_ACCESS_KEY_ID ?? "",
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY ?? "",
    pathStyle: process.env.S3_PATH_STYLE !== "false",
  };
  if (!cfg.endpoint || !cfg.bucket || !cfg.accessKeyId || !cfg.secretAccessKey) {
    throw new Error("S3 storage needs S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID and S3_SECRET_ACCESS_KEY.");
  }
  return cfg;
};

const s3Driver: Driver = {
  name: "s3",
  uploadUrl: (key) => presignS3(s3Config(), "PUT", key, URL_TTL_SECONDS),
  downloadUrl: (key) => presignS3(s3Config(), "GET", key, URL_TTL_SECONDS),
  remove: async (key) => {
    const res = await fetch(presignS3(s3Config(), "DELETE", key, 60), { method: "DELETE" });
    if (!res.ok && res.status !== 404) throw new Error(`Storage delete failed (${res.status})`);
  },
};

export const storage = (): Driver => (process.env.STORAGE_DRIVER === "s3" ? s3Driver : localDriver);

// ─── Server-side copy (profile transfer re-encrypts a snapshot) ──

/** Read a stored file as a stream */
export const openRead = async (key: string): Promise<Readable> => {
  if (storage().name === "local") return fs.createReadStream(localPath(key));
  const res = await fetch(presignS3(s3Config(), "GET", key, URL_TTL_SECONDS));
  if (!res.ok || !res.body) throw new Error(`Storage read failed (${res.status})`);
  return Readable.fromWeb(res.body as import("stream/web").ReadableStream<Uint8Array>);
};

/** Write `size` bytes from a stream to a new file (S3 needs the length up front) */
export const writeFrom = async (key: string, src: Readable, size: number) => {
  if (storage().name === "local") {
    const file = localPath(key);
    await fs.promises.mkdir(path.dirname(file), { recursive: true });
    const tmp = `${file}.part`;
    try {
      await pipeline(src, fs.createWriteStream(tmp));
      await fs.promises.rename(tmp, file);
    } catch (err) {
      await fs.promises.rm(tmp, { force: true });
      throw err;
    }
    return;
  }
  const res = await fetch(presignS3(s3Config(), "PUT", key, URL_TTL_SECONDS), {
    method: "PUT",
    headers: { "content-length": String(size) },
    body: Readable.toWeb(src) as unknown as BodyInit,
    duplex: "half",
  } as RequestInit);
  if (!res.ok) throw new Error(`Storage write failed (${res.status})`);
};
