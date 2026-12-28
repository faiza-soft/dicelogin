import { describe, expect, it, vi } from "vitest";
vi.mock("electron", () => ({ BrowserWindow: { getAllWindows: () => [] }, ipcMain: { handle: vi.fn() } }));
import { adspowerRow, gologinProxy, gologinRow, TOOL_HEADER } from "./toolImport";

const col = (row: string[], name: string) => row[TOOL_HEADER.indexOf(name)];

describe("GoLogin", () => {
  it("takes the name, folder, tags, system, user-agent and proxy", () => {
    const row = gologinRow(
      {
        id: "1",
        name: "Shop 1",
        notes: "n",
        folders: ["Shops", "Other"],
        tags: ["a", "b"],
        os: "lin",
        navigator: { userAgent: "UA" },
        proxy: { mode: "socks5", host: "1.2.3.4", port: 1080, username: "u", password: "p" },
      },
      [{ name: "c", value: "v", domain: ".x.com" }],
    );
    expect(row).toHaveLength(TOOL_HEADER.length);
    expect([col(row, "name"), col(row, "group"), col(row, "tags"), col(row, "os"), col(row, "user agent")]).toEqual(["Shop 1", "Shops", "a, b", "linux", "UA"]);
    expect([col(row, "proxy type"), col(row, "proxy host"), col(row, "proxy port"), col(row, "proxy user"), col(row, "proxy password")]).toEqual(["socks5", "1.2.3.4", "1080", "u", "p"]);
    expect(JSON.parse(col(row, "cookies"))).toEqual([{ name: "c", value: "v", domain: ".x.com" }]);
  });

  it("leaves out GoLogin's own proxies and profiles without one", () => {
    expect(gologinProxy({ id: "1", proxy: { mode: "gologin", host: "x" } })).toBeNull();
    expect(gologinProxy({ id: "1", proxy: { mode: "none" } })).toBeNull();
    expect(col(gologinRow({ id: "1", proxy: { mode: "tor", host: "x" } }), "proxy host")).toBe("");
    // older answers put the proxy on the profile itself
    expect(gologinProxy({ id: "1", proxyType: "HTTP", host: "h", port: "80" })).toMatchObject({ mode: "http", host: "h", port: "80" });
  });
});

describe("AdsPower", () => {
  it("takes the account, proxy and notes; the platform is the account's site", () => {
    const row = adspowerRow({
      profile_no: 7,
      remark: "r",
      group_name: "G",
      platform: "facebook.com",
      username: "me",
      password: "pw",
      fakey: "K",
      user_proxy_config: { proxy_soft: "other", proxy_type: "http", proxy_host: "h", proxy_port: "8080", proxy_user: "u", proxy_password: "p" },
    });
    expect([col(row, "name"), col(row, "notes"), col(row, "group"), col(row, "os")]).toEqual(["AdsPower 7", "r", "G", ""]);
    expect([col(row, "domain name"), col(row, "username"), col(row, "password"), col(row, "fakey")]).toEqual(["facebook.com", "me", "pw", "K"]);
    expect([col(row, "proxy type"), col(row, "proxy host"), col(row, "proxy port")]).toEqual(["http", "h", "8080"]);
  });

  it("no proxy stays empty", () => {
    const row = adspowerRow({ name: "x", user_proxy_config: { proxy_soft: "no_proxy", proxy_host: "h" } });
    expect(col(row, "proxy host")).toBe("");
    expect(col(row, "name")).toBe("x");
  });
});
