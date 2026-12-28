import { describe, expect, it } from "vitest";
import { onSite, readBulkCookieFile } from "./BulkCookiesDialog";

const c = (domain: string) => ({ name: "n", value: "v", domain, hostOnly: false, path: "/", secure: true, httpOnly: false });

describe("bulk cookies", () => {
  it("a site takes its subdomains, not look-alikes", () => {
    expect(onSite(c(".accounts.google.com"), "google.com")).toBe(true);
    expect(onSite(c("google.com"), "https://google.com/x")).toBe(true);
    expect(onSite(c("notgoogle.com"), "google.com")).toBe(false);
    expect(onSite(c("x.com"), "")).toBe(true);
  });

  it("knows a file Export made, and nothing else", () => {
    const file = { dicelogin: "cookies", profiles: [{ id: "a", name: "A", cookies: [c("x.com")] }, { id: 5, cookies: [] }] };
    expect(readBulkCookieFile(JSON.stringify(file))?.profiles.map((p) => p.id)).toEqual(["a"]);
    expect(readBulkCookieFile(JSON.stringify([c("x.com")]))).toBeNull();
    expect(readBulkCookieFile("# Netscape HTTP Cookie File")).toBeNull();
  });
});
