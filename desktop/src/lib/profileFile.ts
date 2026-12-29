import { tr } from "@/i18n/t";
// .dicelogin files — profiles moved between DiceLogin accounts or kept as an offline backup.
// The content (settings, account and proxy passwords, optional cookies) is encrypted with a password
// the user chooses: PBKDF2-SHA256 → AES-256-GCM, all with the browser's own WebCrypto.

export const FILE_FORMAT = "dicelogin-profiles";
const ITERATIONS = 310_000;

type Wrapped = {
  format: typeof FILE_FORMAT;
  version: 1;
  kdf: { name: "PBKDF2"; hash: "SHA-256"; iterations: number; salt: string };
  cipher: { name: "AES-GCM"; iv: string };
  data: string;
};

export type ProfileFileContent = { exportedAt: string; profiles: Record<string, unknown>[] };

const b64 = (buf: ArrayBuffer | Uint8Array) => {
  const bytes = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s);
};
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

const deriveKey = async (password: string, salt: Uint8Array, iterations: number) => {
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations },
    base,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
};

export const encryptProfileFile = async (content: ProfileFileContent, password: string): Promise<string> => {
  if (password.length < 8) throw new Error(tr("Use a password of at least 8 characters."));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(password, salt, ITERATIONS);
  const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, new TextEncoder().encode(JSON.stringify(content)));
  const file: Wrapped = {
    format: FILE_FORMAT,
    version: 1,
    kdf: { name: "PBKDF2", hash: "SHA-256", iterations: ITERATIONS, salt: b64(salt) },
    cipher: { name: "AES-GCM", iv: b64(iv) },
    data: b64(data),
  };
  return JSON.stringify(file, null, 2);
};

export const decryptProfileFile = async (text: string, password: string): Promise<ProfileFileContent> => {
  let file: Wrapped;
  try {
    file = JSON.parse(text) as Wrapped;
  } catch {
    throw new Error(tr("This isn't a DiceLogin profiles file."));
  }
  if (file?.format !== FILE_FORMAT || file.version !== 1) throw new Error(tr("This isn't a DiceLogin profiles file."));
  const iterations = Math.min(Math.max(file.kdf.iterations, 100_000), 5_000_000);
  const key = await deriveKey(password, unb64(file.kdf.salt), iterations);
  let plain: ArrayBuffer;
  try {
    plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(file.cipher.iv) as BufferSource }, key, unb64(file.data) as BufferSource);
  } catch {
    throw new Error(tr("Wrong password, or the file is damaged."));
  }
  const content = JSON.parse(new TextDecoder().decode(plain)) as ProfileFileContent;
  if (!Array.isArray(content.profiles)) throw new Error(tr("The file has no profiles."));
  return content;
};
