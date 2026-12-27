// MCP server (Model Context Protocol) on the Local API: POST /mcp
// AI agents (Claude, Cursor, …) list profiles, open them, and browse with them: open a page, read it,
// click, type, take a screenshot. Same key, same 127.0.0.1-only rules as the Local API.
// Stateless Streamable HTTP: each POST is one JSON-RPC message, answered with JSON.
import { DriverError, driverFor, type PageDriver } from "./pageDriver";

export const MCP_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"];

type Automation = { wsEndpoint: string; debugPort: number; protocol: "cdp" | "webDriverBiDi" };

export type McpDeps = {
  version: string;
  listProfiles: (q: string | null, group: string | null) => Promise<unknown>;
  start: (profileId: string, headless: boolean) => Promise<Automation & { already_open?: boolean }>;
  stop: (profileId: string) => Promise<boolean>;
  running: () => { profile_id: string; automation: boolean }[];
  automationOf: (profileId: string) => Automation | null;
  /** for tests */
  driver?: (a: Automation) => PageDriver;
};

type Json = Record<string, unknown>;
type ToolResult = { content: Json[]; isError?: boolean };

const ID_RE = /^[a-z0-9]{10,40}$/i;
const str = { type: "string" } as const;
const profileId = { type: "string", description: "The profile's id (from list_profiles)" } as const;
const tab = { type: "integer", minimum: 0, description: "Which tab, from list_tabs (default: the first)" } as const;

export const TOOLS = [
  {
    name: "list_profiles",
    description: "List the browser profiles in DiceLogin (id, name, browser, group, tags, proxy, whether it's open).",
    inputSchema: { type: "object", properties: { query: { ...str, description: "Part of the name or a tag" }, group: { ...str, description: "Group name" } } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "start_profile",
    description:
      "Open a profile so it can be used. Each profile has its own fingerprint, proxy and cookies. Returns its DevTools (DiceCore) or WebDriver BiDi (DiceFox) address.",
    inputSchema: {
      type: "object",
      required: ["profile_id"],
      properties: { profile_id: profileId, headless: { type: "boolean", description: "Without a window (default false)" } },
    },
  },
  {
    name: "stop_profile",
    description: "Close a profile (its cookies and data are saved).",
    inputSchema: { type: "object", required: ["profile_id"], properties: { profile_id: profileId } },
  },
  {
    name: "running_profiles",
    description: "Profiles open on this computer right now.",
    inputSchema: { type: "object", properties: {} },
    annotations: { readOnlyHint: true },
  },
  {
    name: "list_tabs",
    description: "The tabs of an open profile, with their numbers, addresses and titles.",
    inputSchema: { type: "object", required: ["profile_id"], properties: { profile_id: profileId } },
    annotations: { readOnlyHint: true },
  },
  {
    name: "open_url",
    description: "Open a web page in a profile (opened with start_profile), in a tab or a new tab, and wait for it to load.",
    inputSchema: {
      type: "object",
      required: ["profile_id", "url"],
      properties: { profile_id: profileId, url: str, tab, new_tab: { type: "boolean" } },
    },
  },
  {
    name: "read_page",
    description:
      "The page's address, title and visible text, plus the links, buttons and fields on it, each with a CSS selector to use with click and type_text.",
    inputSchema: {
      type: "object",
      required: ["profile_id"],
      properties: { profile_id: profileId, tab, max_chars: { type: "integer", minimum: 500, maximum: 100000, description: "Default 20000" } },
    },
    annotations: { readOnlyHint: true },
  },
  {
    name: "click",
    description: "Click an element (a real mouse click) found by a CSS selector.",
    inputSchema: { type: "object", required: ["profile_id", "selector"], properties: { profile_id: profileId, selector: str, tab } },
  },
  {
    name: "type_text",
    description: "Type text with the keyboard into a field (clicked first when a selector is given). submit presses Enter afterwards.",
    inputSchema: {
      type: "object",
      required: ["profile_id", "text"],
      properties: { profile_id: profileId, text: str, selector: str, submit: { type: "boolean" }, tab },
    },
  },
  {
    name: "screenshot",
    description: "A picture (PNG) of what the tab shows.",
    inputSchema: { type: "object", required: ["profile_id"], properties: { profile_id: profileId, tab } },
    annotations: { readOnlyHint: true },
  },
];

class ToolError extends Error {}

const text = (value: unknown): ToolResult => ({
  content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }],
});

const idArg = (args: Json) => {
  const v = args.profile_id;
  if (typeof v !== "string" || !ID_RE.test(v)) throw new ToolError("profile_id is missing or isn't a profile id. Use list_profiles.");
  return v;
};
const tabArg = (args: Json) => {
  if (args.tab === undefined || args.tab === null) return undefined;
  if (!Number.isInteger(args.tab) || (args.tab as number) < 0) throw new ToolError("tab must be a tab number from list_tabs.");
  return args.tab as number;
};
const strArg = (args: Json, name: string, max = 10_000) => {
  const v = args[name];
  if (typeof v !== "string" || !v) throw new ToolError(`${name} is missing.`);
  return v.slice(0, max);
};

const callTool = async (deps: McpDeps, name: string, args: Json): Promise<ToolResult> => {
  if (name === "list_profiles") {
    const q = typeof args.query === "string" ? args.query : null;
    const group = typeof args.group === "string" ? args.group : null;
    return text(await deps.listProfiles(q, group));
  }
  if (name === "running_profiles") return text(deps.running());
  if (name === "start_profile") {
    const id = idArg(args);
    const a = await deps.start(id, args.headless === true);
    return text({ profile_id: id, opened: !a.already_open, ws_endpoint: a.wsEndpoint, protocol: a.protocol });
  }
  if (name === "stop_profile") {
    const id = idArg(args);
    return text({ profile_id: id, stopped: await deps.stop(id) });
  }

  // tools that work inside an open profile
  const id = idArg(args);
  const automation = deps.automationOf(id);
  if (!automation) throw new ToolError("This profile isn't open for automation. Call start_profile first.");
  const driver = (deps.driver ?? driverFor)(automation);
  try {
    switch (name) {
      case "list_tabs":
        return text(await driver.tabs());
      case "open_url":
        return text(await driver.open(strArg(args, "url", 4000), { tab: tabArg(args), newTab: args.new_tab === true }));
      case "read_page": {
        const max = Number.isInteger(args.max_chars) ? Math.min(100_000, Math.max(500, args.max_chars as number)) : 20_000;
        return text(await driver.read(tabArg(args), max));
      }
      case "click":
        await driver.click(tabArg(args), strArg(args, "selector", 2000));
        return text("Clicked.");
      case "type_text": {
        const selector = typeof args.selector === "string" && args.selector ? args.selector.slice(0, 2000) : undefined;
        const typed = typeof args.text === "string" ? args.text.slice(0, 10_000) : "";
        await driver.type(tabArg(args), selector, typed, args.submit === true);
        return text(args.submit === true ? "Typed and pressed Enter." : "Typed.");
      }
      case "screenshot":
        return { content: [{ type: "image", data: await driver.screenshot(tabArg(args)), mimeType: "image/png" }] };
      default:
        throw new ToolError(`No tool called ${name}.`);
    }
  } finally {
    driver.close();
  }
};

const rpcError = (id: unknown, code: number, message: string) => ({ jsonrpc: "2.0", id: id ?? null, error: { code, message } });

/** One JSON-RPC message in, its answer out (null for a notification: no answer) */
export const handleMcp = async (msg: unknown, deps: McpDeps): Promise<Json | null> => {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) return rpcError(null, -32600, "Send one JSON-RPC message.");
  const { id, method, params } = msg as { id?: unknown; method?: unknown; params?: Json };
  if (typeof method !== "string") return rpcError(id, -32600, "Invalid request.");
  const isNotification = id === undefined;
  if (isNotification) return null;

  switch (method) {
    case "initialize": {
      const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: MCP_VERSIONS.includes(asked) ? asked : MCP_VERSIONS[0],
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "dicelogin", title: "DiceLogin", version: deps.version },
          instructions:
            "DiceLogin runs browser profiles, each with its own fingerprint, proxy and cookies. Find a profile with list_profiles, open it with start_profile, then use open_url, read_page, click, type_text and screenshot. Close it with stop_profile when done.",
        },
      };
    }
    case "ping":
      return { jsonrpc: "2.0", id, result: {} };
    case "tools/list":
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    case "tools/call": {
      const name = typeof params?.name === "string" ? params.name : "";
      if (!TOOLS.some((t) => t.name === name)) return rpcError(id, -32602, `Unknown tool: ${name}`);
      const args = params?.arguments && typeof params.arguments === "object" ? (params.arguments as Json) : {};
      try {
        return { jsonrpc: "2.0", id, result: await callTool(deps, name, args) };
      } catch (err) {
        // a tool that fails tells the agent why, so it can try something else
        const message = err instanceof ToolError || err instanceof DriverError ? err.message : (err as Error)?.message || "The tool failed.";
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: message }], isError: true } };
      }
    }
    default:
      return rpcError(id, -32601, `Method not found: ${method}`);
  }
};
