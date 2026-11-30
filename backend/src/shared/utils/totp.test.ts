import { describe, expect, it } from "vitest";
import {
  base32Decode,
  base32Encode,
  generateBackupCodes,
  generateTotpSecret,
  normalizeBackupCode,
  otpauthUrl,
  totpAt,
  verifyTotp,
} from "./totp.js";

// RFC 6238 test secret "12345678901234567890" (ASCII), SHA1
const RFC_SECRET = base32Encode(Buffer.from("12345678901234567890"));

describe("totp", () => {
  it("base32 round-trips", () => {
    const buf = Buffer.from("hello world, DiceLogin!");
    expect(base32Decode(base32Encode(buf)).toString()).toBe(buf.toString());
    expect(base32Encode(Buffer.from("12345678901234567890"))).toBe("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  });

  it("matches the RFC 6238 test vectors (last 6 digits)", () => {
    // T = 59s → 94287082, T = 1111111109 → 07081804, T = 2000000000 → 69279037
    expect(totpAt(RFC_SECRET, Math.floor(59 / 30))).toBe("287082");
    expect(totpAt(RFC_SECRET, Math.floor(1111111109 / 30))).toBe("081804");
    expect(totpAt(RFC_SECRET, Math.floor(2000000000 / 30))).toBe("279037");
  });

  it("accepts one step of clock drift and returns the step", () => {
    const now = 1_700_000_000_000;
    const step = Math.floor(now / 30000);
    const secret = generateTotpSecret();
    expect(verifyTotp(secret, totpAt(secret, step), now)).toBe(step);
    expect(verifyTotp(secret, totpAt(secret, step - 1), now)).toBe(step - 1);
    expect(verifyTotp(secret, totpAt(secret, step + 1), now)).toBe(step + 1);
    expect(verifyTotp(secret, totpAt(secret, step - 3), now)).toBeNull();
    expect(verifyTotp(secret, "abc123", now)).toBeNull();
  });

  it("builds an otpauth link", () => {
    expect(otpauthUrl("ABC", "a@b.com")).toBe(
      "otpauth://totp/DiceLogin%3Aa%40b.com?secret=ABC&issuer=DiceLogin&algorithm=SHA1&digits=6&period=30",
    );
  });

  it("makes unique backup codes", () => {
    const codes = generateBackupCodes();
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect(codes[0]).toMatch(/^[a-z0-9]{4}-[a-z0-9]{4}$/);
    expect(normalizeBackupCode(" K3F9-2M8Q ")).toBe("k3f92m8q");
  });
});
