import crypto from "crypto";

// DB-তে secret (proxy password, platform password, 2FA secret) AES-256-GCM দিয়ে encrypt।
// Format: "enc:v1:<iv>:<tag>:<ciphertext>" (base64url) — একই String column-এ বসে।
// Key: DATA_ENCRYPTION_KEY (32 byte, base64)। Key হারালে secret আর পড়া যাবে না — backup রাখুন।

const PREFIX = "enc:v1:";
let cachedKey: Buffer | null = null;

const key = (): Buffer => {
  if (cachedKey) return cachedKey;
  const raw = process.env.DATA_ENCRYPTION_KEY;
  const buf = raw ? Buffer.from(raw, "base64") : Buffer.alloc(0);
  if (buf.length !== 32) {
    throw new Error("DATA_ENCRYPTION_KEY must be 32 bytes, base64-encoded. Secrets cannot be stored without it.");
  }
  cachedKey = buf;
  return buf;
};

/** Startup-এ ডাকা হয় — key না থাকলে server চালু হয় না (নীরবে plaintext লেখার বদলে) */
export const assertEncryptionKey = () => void key();

export const isEncrypted = (value: string | null | undefined) => typeof value === "string" && value.startsWith(PREFIX);

export const encryptSecret = (value: string | null | undefined): string | null => {
  if (value === null || value === undefined || value === "") return value ?? null;
  if (isEncrypted(value)) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key(), iv);
  const ct = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return PREFIX + [iv, tag, ct].map((b) => b.toString("base64url")).join(":");
};

/** পুরনো plaintext মান (prefix ছাড়া) যেমন আছে তেমনই ফেরত দেয় */
export const decryptSecret = (value: string | null | undefined): string | null => {
  if (value === null || value === undefined || value === "") return value ?? null;
  if (!isEncrypted(value)) return value;
  const [iv, tag, ct] = value.slice(PREFIX.length).split(":").map((p) => Buffer.from(p, "base64url"));
  const decipher = crypto.createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ct), decipher.final()]).toString("utf8");
};
