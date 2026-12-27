import net from "net";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

// CI runs unit tests without the Electron program — proxyIpc loads electron and the launcher
vi.mock("electron", () => ({ app: { getPath: () => "", on: vi.fn() }, BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn(), on: vi.fn() } }));
vi.mock("./launcher", () => ({ runningProxies: () => [] }));
import { chooseUpstream, startProfileProxy, upstreamUrl } from "./profileProxy";
import { callChangeIpUrl } from "./proxyIpc";

describe("upstreamUrl", () => {
  it("encodes passwords with ':' and '@'", () => {
    expect(upstreamUrl({ type: "http", host: "h", port: 1, username: "u@x", password: "p:w@d" })).toBe("http://u%40x:p%3Aw%40d@h:1");
  });
  it("socks4 carries only the user id", () => {
    expect(upstreamUrl({ type: "socks4", host: "h", port: 1080, username: "id", password: "ignored" })).toBe("socks4a://id@h:1080");
  });
  it("SOCKS proxies look up site names themselves (no DNS on this computer)", () => {
    expect(upstreamUrl({ type: "socks5", host: "h", port: 1080, username: "u", password: "p" })).toBe("socks5h://u:p@h:1080");
  });
  it("https proxies are reached with CONNECT (http scheme)", () => {
    expect(upstreamUrl({ type: "https", host: "h", port: 8443, username: null, password: null })).toBe("http://h:8443");
  });
});

// a tiny HTTP CONNECT proxy that says yes to everything and doesn't forward anything
let okProxy: net.Server;
let okPort = 0;
let deadPort = 0;
beforeAll(async () => {
  okProxy = net.createServer((s) => {
    s.once("data", () => s.write("HTTP/1.1 200 Connection established\r\n\r\n"));
    s.on("error", () => {});
  });
  await new Promise<void>((r) => okProxy.listen(0, "127.0.0.1", r));
  okPort = (okProxy.address() as net.AddressInfo).port;
  // a port that nothing listens on
  const tmp = net.createServer();
  await new Promise<void>((r) => tmp.listen(0, "127.0.0.1", r));
  deadPort = (tmp.address() as net.AddressInfo).port;
  await new Promise((r) => tmp.close(r));
});
afterAll(() => okProxy.close());

const up = (port: number, name?: string) => ({ type: "http", host: "127.0.0.1", port, username: null, password: null, name });

describe("chooseUpstream (failover)", () => {
  it("doesn't check anything without backups", async () => {
    const r = await chooseUpstream(up(deadPort), []);
    expect(r.upstream.port).toBe(deadPort);
    expect(r.warning).toBeNull();
  });
  it("keeps the main proxy when it answers", async () => {
    const r = await chooseUpstream(up(okPort), [up(deadPort)]);
    expect(r.upstream.port).toBe(okPort);
    expect(r.warning).toBeNull();
  });
  it("switches to the first backup that answers", async () => {
    const r = await chooseUpstream(up(deadPort), [up(deadPort, "dead"), up(okPort, "Spare")]);
    expect(r.upstream.port).toBe(okPort);
    expect(r.warning).toContain("Spare");
  });
  it("refuses to open when nothing answers (never no proxy)", async () => {
    await expect(chooseUpstream(up(deadPort), [up(deadPort)])).rejects.toThrow(/not opened/);
  });
});

describe("startProfileProxy", () => {
  it("listens on 127.0.0.1 without a password and closes cleanly", async () => {
    const p = await startProfileProxy(up(okPort));
    expect(p.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    expect(p.bytes()).toBe(0);
    await p.close();
  });
});

describe("callChangeIpUrl", () => {
  it("only calls http(s) links", async () => {
    await expect(callChangeIpUrl("file:///c:/windows")).rejects.toThrow(/http/);
    await expect(callChangeIpUrl("not a link")).rejects.toThrow(/valid/);
  });
});
