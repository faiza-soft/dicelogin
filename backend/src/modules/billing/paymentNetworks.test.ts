import { describe, expect, it } from "vitest";
import { explorerUrl, normalizeTxId, readScreenshot, validAddress } from "./paymentNetworks.js";

const hex = "ab".repeat(32);

describe("payment networks", () => {
  it("addresses", () => {
    expect(validAddress("TRC20", "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE")).toBe(true);
    expect(validAddress("TRC20", "0x1111111111111111111111111111111111111111")).toBe(false);
    expect(validAddress("BEP20", "0x1111111111111111111111111111111111111111")).toBe(true);
    expect(validAddress("ERC20", "0x11111")).toBe(false);
    expect(validAddress("LTC", "LQ3B36Yv2rBTxdgAdYpU2UcEZsaNwXeATk")).toBe(true);
    expect(validAddress("LTC", "ltc1qg42tkwuuxefutzxezdkdel39gfstuap288mfea")).toBe(true);
    expect(validAddress("LTC", "TQn9Y2khEsLJW1ChVWFMSMeRDow5KcbLSE")).toBe(false);
  });

  it("transaction IDs: one stored form per network, pasted links accepted", () => {
    expect(normalizeTxId("TRC20", hex.toUpperCase())).toBe(hex);
    expect(normalizeTxId("TRC20", `0x${hex}`)).toBe(hex);
    expect(normalizeTxId("BEP20", hex)).toBe(`0x${hex}`);
    expect(normalizeTxId("ERC20", `https://etherscan.io/tx/0x${hex}?x=1`)).toBe(`0x${hex}`);
    expect(normalizeTxId("LTC", `${hex}ff`)).toBeNull(); // longer than a hash
    expect(normalizeTxId("LTC", "12345")).toBeNull();
    expect(explorerUrl("TRC20", hex)).toBe(`https://tronscan.org/#/transaction/${hex}`);
  });

  it("screenshots: real PNG / JPEG / WebP only, 3 MB at most", () => {
    const b64 = (b: Buffer) => b.toString("base64");
    const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(20)]);
    const jpg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(20)]);
    const webp = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBP"), Buffer.alloc(20)]);
    expect(readScreenshot(`data:image/png;base64,${b64(png)}`)?.type).toBe("image/png");
    // the claimed type doesn't matter, the bytes do
    expect(readScreenshot(`data:image/webp;base64,${b64(jpg)}`)?.type).toBe("image/jpeg");
    expect(readScreenshot(`data:image/jpeg;base64,${b64(webp)}`)?.type).toBe("image/webp");
    expect(readScreenshot(`data:image/png;base64,${b64(Buffer.from("<svg onload=alert(1)></svg>"))}`)).toBeNull();
    expect(readScreenshot(`data:image/svg+xml;base64,${b64(png)}`)).toBeNull();
    const big = Buffer.concat([png, Buffer.alloc(3 * 1024 * 1024)]);
    expect(readScreenshot(`data:image/png;base64,${b64(big)}`)).toBeNull();
  });
});
