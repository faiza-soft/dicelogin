import { describe, expect, it } from "vitest";
import { browserName } from "./clientInfo.js";
import { siteUrl } from "./siteUrl.js";
import { decryptSecret, encryptSecret, isEncrypted } from "./secretBox.js";
import { assertGroupAllowed, canSeeGroup, type Workspace } from "../../middlewares/workspace.js";
import { normalizeTags } from "../../modules/profile/profile.service.js";

describe("browserName", () => {
  it.each([
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36", "Chrome on Windows"],
    ["Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/146.0.0.0 Safari/537.36 Edg/146.0", "Edge on Windows"],
    ["Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0; rv:160.0) Gecko/20100101 Firefox/160.0", "Firefox on macOS"],
    ["Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/604.1", "Safari on iOS"],
    ["curl/8.0", "Browser"],
  ])("%s → %s", (ua, name) => {
    expect(browserName(ua)).toBe(name);
  });
});

describe("secretBox", () => {
  it("encrypts with a random IV and decrypts back", () => {
    const a = encryptSecret("hunter2")!;
    const b = encryptSecret("hunter2")!;
    expect(isEncrypted(a)).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain("hunter2");
    expect(decryptSecret(a)).toBe("hunter2");
  });

  it("leaves empty values and old plaintext alone", () => {
    expect(encryptSecret("")).toBe("");
    expect(encryptSecret(null)).toBeNull();
    expect(decryptSecret("legacy-plain")).toBe("legacy-plain");
  });

  it("does not encrypt twice", () => {
    const once = encryptSecret("x")!;
    expect(encryptSecret(once)).toBe(once);
  });

  it("rejects a tampered value", () => {
    const enc = encryptSecret("secret")!;
    const tampered = enc.slice(0, -2) + (enc.endsWith("A") ? "BB" : "AA");
    expect(() => decryptSecret(tampered)).toThrow();
  });
});

describe("normalizeTags", () => {
  it("trims, collapses spaces, drops empties and case-insensitive duplicates (first spelling wins)", () => {
    expect(normalizeTags(["  Ads ", "ads", "warm   up", "", 5, "VIP", "vip"])).toEqual(["Ads", "warm up", "VIP"]);
  });

  it("caps tag length at 30", () => {
    expect(normalizeTags(["x".repeat(40)])[0]).toHaveLength(30);
  });

  it("rejects more than 20 tags", () => {
    expect(() => normalizeTags(Array.from({ length: 21 }, (_, i) => `t${i}`))).toThrow(/up to 20 tags/);
  });

  it("returns [] for anything that is not a list", () => {
    expect(normalizeTags("ads")).toEqual([]);
  });
});

describe("workspace group access", () => {
  const owner: Workspace = { ownerId: "o", ownerEmail: "o@x.dev", role: "OWNER", groupIds: null };
  const member: Workspace = { ownerId: "o", ownerEmail: "o@x.dev", role: "MEMBER", groupIds: ["g1"] };

  it("owner / admin see every group, including no group", () => {
    expect(canSeeGroup(owner, null)).toBe(true);
    expect(canSeeGroup(owner, "g2")).toBe(true);
  });

  it("members only see their groups, never ungrouped profiles", () => {
    expect(canSeeGroup(member, "g1")).toBe(true);
    expect(canSeeGroup(member, "g2")).toBe(false);
    expect(canSeeGroup(member, null)).toBe(false);
  });

  it("limited roles must keep profiles in their groups", () => {
    expect(() => assertGroupAllowed(owner, null)).not.toThrow();
    expect(() => assertGroupAllowed(member, "g1")).not.toThrow();
    expect(() => assertGroupAllowed(member, "g2")).toThrow(/groups you have access to/);
    expect(() => assertGroupAllowed(member, null)).toThrow();
  });
});

describe("siteUrl", () => {
  it("uses the first CLIENT_URL entry for links, without a trailing slash", () => {
    const before = process.env.CLIENT_URL;
    process.env.CLIENT_URL = " https://dicelogin.com/ , http://localhost:17800";
    expect(siteUrl()).toBe("https://dicelogin.com");
    process.env.CLIENT_URL = "";
    expect(siteUrl()).toBe("https://dicelogin.com");
    process.env.CLIENT_URL = before;
  });
});
