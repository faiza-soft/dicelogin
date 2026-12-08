import { afterEach, describe, expect, it } from "vitest";
import { checkProxyService, proxyTarget } from "./proxy.service.js";

const blocked = /Private and local addresses/;

describe("which proxy the server may connect to", () => {
  afterEach(() => {
    delete process.env.WEBHOOK_ALLOW_PRIVATE;
  });

  it.each(["127.0.0.1", "10.0.0.5", "172.17.0.2", "192.168.1.1", "169.254.169.254", "::1", "[::1]", "0.0.0.0", "localhost"])(
    "refuses %s — the server's own network",
    async (host) => {
      expect(await proxyTarget(host, 5432)).toEqual({ error: expect.stringMatching(blocked) });
    },
  );

  it("refuses a host that is really a URL or has a password in it", async () => {
    for (const host of ["evil.com/x", "user:pw@evil.com", "http://evil.com", "a b.com", ""]) {
      expect(await proxyTarget(host, 8080)).toEqual({ error: expect.stringMatching(/host name or IP address only/) });
    }
  });

  it("refuses a bad port", async () => {
    for (const port of [0, 70000, "80; rm", 1.5]) {
      expect(await proxyTarget("8.8.8.8", port)).toEqual({ error: expect.stringMatching(/port/) });
    }
  });

  it("allows a public address, and gives the address it will use", async () => {
    expect(await proxyTarget("8.8.8.8", 8080)).toEqual({ address: "8.8.8.8" });
    expect(await proxyTarget("2001:4860:4860::8888", 1080)).toEqual({ address: "[2001:4860:4860::8888]" });
  });

  it("a check of a private address answers without connecting", async () => {
    const res = await checkProxyService({ type: "http", host: "127.0.0.1", port: 5432 });
    expect(res).toEqual({ success: false, error: expect.stringMatching(blocked) });
  });

  it("local development and tests can still check a proxy on this computer", async () => {
    process.env.WEBHOOK_ALLOW_PRIVATE = "1";
    expect(await proxyTarget("127.0.0.1", 8080)).toEqual({ address: "127.0.0.1" });
  });
});
