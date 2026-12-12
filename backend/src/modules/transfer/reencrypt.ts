import crypto from "crypto";
import { Readable } from "stream";

// A cloud copy is  "DLS1" | iv (12) | AES-256-GCM(gzip(entries)) | tag (16)  — see desktop/electron/syncArchive.ts.
// Moving a profile to another account re-encrypts it with that account's key: decipher with the old key,
// cipher with the new key and a new iv, chunk by chunk, so a large copy never sits in memory.
// The size stays the same. The old key's tag is checked at the end: a damaged file throws.

const MAGIC = Buffer.from("DLS1");
const HEAD = MAGIC.length + 12;
const TAG = 16;

export const reencryptStream = (src: AsyncIterable<Buffer | string>, oldKeyB64: string, newKeyB64: string) => {
  const oldKey = Buffer.from(oldKeyB64, "base64");
  const newKey = Buffer.from(newKeyB64, "base64");
  if (oldKey.length !== 32 || newKey.length !== 32) throw new Error("Bad workspace key");
  const hash = crypto.createHash("sha256");
  const result = { sha256: "", bytes: 0 };

  async function* run() {
    let head: Buffer = Buffer.alloc(0);
    let tail: Buffer = Buffer.alloc(0);
    let decipher: crypto.DecipherGCM | null = null;
    let cipher: crypto.CipherGCM | null = null;
    const emit = (b: Buffer) => {
      hash.update(b);
      result.bytes += b.length;
      return b;
    };
    for await (const raw of src) {
      let chunk: Buffer = typeof raw === "string" ? Buffer.from(raw) : raw;
      if (!decipher) {
        head = Buffer.concat([head, chunk]);
        if (head.length < HEAD) continue;
        if (!head.subarray(0, 4).equals(MAGIC)) throw new Error("This isn't a DiceLogin backup.");
        decipher = crypto.createDecipheriv("aes-256-gcm", oldKey, head.subarray(4, HEAD));
        const iv = crypto.randomBytes(12);
        cipher = crypto.createCipheriv("aes-256-gcm", newKey, iv);
        yield emit(Buffer.concat([MAGIC, iv]));
        chunk = head.subarray(HEAD);
      }
      // the last 16 bytes are the tag: always hold them back
      const all = tail.length ? Buffer.concat([tail, chunk]) : chunk;
      if (all.length <= TAG) {
        tail = all;
        continue;
      }
      tail = Buffer.from(all.subarray(all.length - TAG));
      const plain = decipher.update(all.subarray(0, all.length - TAG));
      const out = cipher!.update(plain);
      if (out.length) yield emit(out);
    }
    if (!decipher || tail.length < TAG) throw new Error("Damaged backup.");
    decipher.setAuthTag(tail);
    decipher.final(); // throws when the old key or the file is wrong
    const last = cipher!.final();
    if (last.length) yield emit(last);
    yield emit(cipher!.getAuthTag());
    result.sha256 = hash.digest("hex");
  }

  return { stream: Readable.from(run()), result };
};
