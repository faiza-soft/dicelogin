import { describe, expect, it, vi } from "vitest";
import { handleMcp, TOOLS, type McpDeps } from "./mcp";
import { checkUrl, DriverError, type PageDriver } from "./pageDriver";

const ID = "cmabc123def456ghi";
const AUTOMATION = { wsEndpoint: "ws://127.0.0.1:9/devtools/browser/x", debugPort: 9, protocol: "cdp" as const };

const fakeDriver = (): PageDriver & { calls: string[] } => {
  const calls: string[] = [];
  return {
    calls,
    tabs: async () => [{ index: 0, url: "https://a.test/", title: "A" }],
    open: async (url, o) => (calls.push(`open ${url} ${o.newTab ? "new" : (o.tab ?? 0)}`), { index: 1, url, title: "B" }),
    read: async (tab, max) => (calls.push(`read ${tab ?? 0} ${max}`), { url: "https://a.test/", title: "A", text: "hi", truncated: false, elements: [] }),
    click: async (_t, s) => {
      if (s === "#gone") throw new DriverError(`Nothing on the page matches "${s}".`);
      calls.push(`click ${s}`);
    },
    type: async (_t, s, text, submit) => void calls.push(`type ${s} ${text} ${submit}`),
    screenshot: async () => "iVBORw0KGgo=",
    close: () => void calls.push("close"),
  };
};

const setup = (open = true) => {
  const driver = fakeDriver();
  const deps: McpDeps = {
    version: "1.2.3",
    listProfiles: vi.fn(async () => [{ profile_id: ID, name: "Shop 1" }]),
    start: vi.fn(async () => AUTOMATION),
    stop: vi.fn(async () => true),
    running: () => [{ profile_id: ID, automation: open }],
    automationOf: () => (open ? AUTOMATION : null),
    driver: () => driver,
  };
  return { deps, driver };
};

const call = (deps: McpDeps, name: string, args: Record<string, unknown> = {}) =>
  handleMcp({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name, arguments: args } }, deps) as Promise<{
    result: { content: { type: string; text?: string; data?: string }[]; isError?: boolean };
  }>;

describe("MCP server", () => {
  it("initializes with the client's protocol version when it knows it", async () => {
    const { deps } = setup();
    const r = (await handleMcp({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } }, deps)) as {
      result: { protocolVersion: string; serverInfo: { version: string }; capabilities: object };
    };
    expect(r.result.protocolVersion).toBe("2025-03-26");
    expect(r.result.serverInfo.version).toBe("1.2.3");
    expect(r.result.capabilities).toHaveProperty("tools");
    const later = (await handleMcp({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "2099-01-01" } }, deps)) as {
      result: { protocolVersion: string };
    };
    expect(later.result.protocolVersion).toBe("2025-06-18");
  });

  it("answers no notification, lists tools, refuses unknown methods and bad messages", async () => {
    const { deps } = setup();
    expect(await handleMcp({ jsonrpc: "2.0", method: "notifications/initialized" }, deps)).toBeNull();
    const list = (await handleMcp({ jsonrpc: "2.0", id: 3, method: "tools/list" }, deps)) as { result: { tools: { name: string }[] } };
    expect(list.result.tools.map((t) => t.name)).toEqual(TOOLS.map((t) => t.name));
    expect(await handleMcp({ jsonrpc: "2.0", id: 4, method: "resources/list" }, deps)).toMatchObject({ error: { code: -32601 } });
    expect(await handleMcp([{ id: 1 }], deps)).toMatchObject({ error: { code: -32600 } });
    expect(await handleMcp({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "rm" } }, deps)).toMatchObject({ error: { code: -32602 } });
  });

  it("lists, starts and stops profiles", async () => {
    const { deps } = setup();
    expect(JSON.parse((await call(deps, "list_profiles", { query: "shop" })).result.content[0].text!)).toEqual([{ profile_id: ID, name: "Shop 1" }]);
    expect(deps.listProfiles).toHaveBeenCalledWith("shop", null);
    const started = JSON.parse((await call(deps, "start_profile", { profile_id: ID, headless: true })).result.content[0].text!);
    expect(started).toMatchObject({ profile_id: ID, opened: true, protocol: "cdp" });
    expect(deps.start).toHaveBeenCalledWith(ID, true);
    expect(JSON.parse((await call(deps, "stop_profile", { profile_id: ID })).result.content[0].text!)).toEqual({ profile_id: ID, stopped: true });
  });

  it("browses in an open profile, closing the connection after each tool", async () => {
    const { deps, driver } = setup();
    await call(deps, "open_url", { profile_id: ID, url: "https://b.test", new_tab: true });
    await call(deps, "read_page", { profile_id: ID, tab: 1, max_chars: 10 });
    await call(deps, "click", { profile_id: ID, selector: "#buy" });
    await call(deps, "type_text", { profile_id: ID, selector: "#q", text: "shoes", submit: true });
    const shot = await call(deps, "screenshot", { profile_id: ID });
    expect(shot.result.content[0]).toEqual({ type: "image", data: "iVBORw0KGgo=", mimeType: "image/png" });
    expect(driver.calls).toEqual([
      "open https://b.test new",
      "close",
      "read 1 500",
      "close",
      "click #buy",
      "close",
      "type #q shoes true",
      "close",
      "close",
    ]);
  });

  it("explains failures to the agent instead of failing the request", async () => {
    const { deps } = setup();
    const missing = await call(deps, "click", { profile_id: ID, selector: "#gone" });
    expect(missing.result.isError).toBe(true);
    expect(missing.result.content[0].text).toMatch(/Nothing on the page matches/);
    expect((await call(deps, "read_page", { profile_id: "../x" })).result.content[0].text).toMatch(/profile_id/);
    expect((await call(deps, "read_page", { profile_id: ID, tab: -1 })).result.isError).toBe(true);
    const closed = setup(false);
    expect((await call(closed.deps, "read_page", { profile_id: ID })).result.content[0].text).toMatch(/start_profile first/);
  });
});

describe("page addresses", () => {
  it("adds https:// and refuses other kinds of address", () => {
    expect(checkUrl("example.com/a")).toBe("https://example.com/a");
    expect(checkUrl("http://x.test")).toBe("http://x.test/");
    expect(() => checkUrl("file:///etc/passwd")).toThrow(/http/);
    expect(() => checkUrl("javascript:alert(1)")).toThrow(/http/);
  });
});
