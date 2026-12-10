import { webcrypto } from "crypto";
import { describe, expect, it } from "vitest";
import { getStartPageHtml, placeText, platformName, startPageHasSecrets, TOTP_JS, totpSecret } from "./startPage";

const base = {
  id: "cmabc1234567",
  number: 12,
  name: "Shop <1>",
  browserType: "chromium",
  browserVersion: 146,
  os: "windows",
  osVersion: "11",
  userAgent: "Mozilla/5.0 Test",
  proxy: { type: "socks5", host: "proxy.example", port: 1080 },
  group: { name: "Ads" },
  tags: ["us", "main"],
  platforms: [{ platformKey: "facebook", username: "anna@example.com", twoFAKey: "JBSW Y3DP EHPK 3PXP" }],
};

describe("start page", () => {
  it("shows where the browser appears to be, and the profile's number, group and tags", () => {
    const html = getStartPageHtml(base, {
      engineVersion: "146.0.7680.153",
      place: { ip: "170.117.179.18", country: "United States", region: "Texas", city: "Navasota", postal: "77868" },
      timezone: "America/Chicago",
      language: "en-US",
    });
    expect(html).toContain('<span id="ip">170.117.179.18</span>');
    expect(html).toContain("Navasota, Texas, United States");
    expect(html).toContain("<b>#12</b>");
    expect(html).toContain("Ads");
    expect(html).toContain('<span class="chip">us</span>');
    expect(html).toContain("DiceCore 146.0.7680.153");
    expect(html).toContain("America/Chicago");
    expect(html).toContain("77868");
    expect(html).toContain("<title>#12 · Shop &lt;1&gt; · DiceLogin</title>");
    expect(html).not.toContain("Shop <1>");
  });

  it("shows each account's username and a live 2FA code, never its password", () => {
    const html = getStartPageHtml({ ...base, platforms: [{ ...base.platforms[0], password: "SECRET-PASS" } as never] });
    expect(html).toContain("anna@example.com");
    expect(html).toContain('data-totp="JBSWY3DPEHPK3PXP"');
    expect(html).not.toContain("SECRET-PASS");
  });

  it("asks an IP service from the page when the launcher didn't look the IP up", () => {
    const html = getStartPageHtml({ ...base, proxy: null }, {});
    expect(html).toContain("Checking IP…");
    expect(html).toContain('"place":null');
    expect(html).toContain("Direct connection (no proxy)");
  });

  it("keeps data in the page's script from closing the script tag", () => {
    const html = getStartPageHtml(base, { place: { ip: "1.2.3.4", city: "</script><b>x" } });
    const data = html.slice(html.indexOf('id="dl-data">'), html.indexOf("</script>", html.indexOf('id="dl-data">')));
    expect(data).not.toContain("</script");
    expect(data).toContain("\\u003c/script>");
  });

  it("knows when the page holds 2FA keys (then its file is removed once read)", () => {
    expect(startPageHasSecrets(base)).toBe(true);
    expect(startPageHasSecrets({ ...base, platforms: [{ platformKey: "x", username: "a", twoFAKey: "" }] })).toBe(false);
    expect(startPageHasSecrets({ ...base, platforms: [{ platformKey: "x", twoFAKey: "not a key!" }] })).toBe(false);
  });
});

describe("2FA keys", () => {
  it("reads keys with spaces, lower case or an otpauth:// link", () => {
    expect(totpSecret("jbsw y3dp ehpk 3pxp")).toBe("JBSWY3DPEHPK3PXP");
    expect(totpSecret("otpauth://totp/Shop:anna?secret=JBSWY3DPEHPK3PXP&issuer=Shop")).toBe("JBSWY3DPEHPK3PXP");
    expect(totpSecret("JBSWY3DPEHPK3PXP====")).toBe("JBSWY3DPEHPK3PXP");
    expect(totpSecret("12345")).toBe("");
    expect(totpSecret(null)).toBe("");
  });

  it("the page's code matches RFC 6238 (SHA-1 test key)", async () => {
    // RFC 6238 key "12345678901234567890" in base32; codes are the last 6 of the RFC's 8 digits
    const secret = "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ";
    const run = new Function("crypto", `${TOTP_JS}; return { totp };`) as (c: unknown) => { totp: (s: string, step: number) => Promise<string> };
    const { totp } = run(webcrypto);
    expect(await totp(secret, Math.floor(59 / 30))).toBe("287082");
    expect(await totp(secret, Math.floor(1111111109 / 30))).toBe("081804");
    expect(await totp(secret, Math.floor(20000000000 / 30))).toBe("353130");
  });
});

describe("place", () => {
  it("joins city, region and country without repeats", () => {
    expect(placeText({ city: "Tokyo", region: "Tokyo", country: "Japan" })).toBe("Tokyo, Japan");
    expect(placeText({ countryCode: "DE" })).toBe("DE");
    expect(placeText(null)).toBe("");
  });
});

describe("account names", () => {
  it("writes well-known sites the way they write themselves", () => {
    expect(platformName("tiktok")).toBe("TikTok");
    expect(platformName("facebook")).toBe("Facebook");
    expect(platformName("")).toBe("Account");
  });
});
