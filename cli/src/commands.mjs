import fs from "node:fs";
import { UsageError, int, list, str } from "./args.mjs";
import { ago, browserName, proxyText, table } from "./format.mjs";
import { parseProxy } from "./proxy.mjs";

/**
 * @typedef {{
 *   cloud: (method: string, path: string, body?: unknown, headers?: Record<string, string>) => Promise<any>,
 *   local: (method: string, path: string, body?: unknown) => Promise<any>,
 *   flags: Record<string, any>,
 *   args: string[],
 *   print: (value: unknown, human?: () => string) => void,
 *   readText: (source: string) => Promise<string>,
 * }} Ctx
 */

const OS = ["windows", "mac", "linux", "android", "ios"];
const BROWSERS = { chromium: "chromium", dicecore: "chromium", chrome: "chromium", firefox: "firefox", dicefox: "firefox" };

const need = (args, i, what) => {
  if (!args[i]) throw new UsageError(`Missing ${what}.`);
  return args[i];
};

/** "#12" or "12" is the profile's number; anything else its id */
export const resolveProfile = async (ctx, ref) => {
  const m = ref.match(/^#?(\d{1,7})$/);
  if (!m) return ref;
  const { profiles } = await ctx.cloud("GET", "/profiles");
  const hit = profiles.find((p) => p.number === Number(m[1]));
  if (!hit) throw new UsageError(`No profile #${m[1]}.`);
  return hit.id;
};

/** "finished: 3 done, 1 failed" / "running: 2 of 5" */
export const runProgress = (r) => {
  const c = r.counts ?? {};
  const parts = ["done", "failed", "cancelled", "missed"].filter((k) => c[k]).map((k) => `${c[k]} ${k}`);
  return r.finished ? `finished${parts.length ? `: ${parts.join(", ")}` : ""}` : `running: ${(r.total ?? 0) - (c.queued ?? 0) - (c.running ?? 0)} of ${r.total ?? 0}`;
};

const profileRows = (profiles) =>
  table(profiles, [
    ["#", (p) => p.number],
    ["id", (p) => p.id],
    ["name", (p) => p.name],
    ["browser", (p) => `${browserName(p.browserType)} ${p.browserVersion ?? ""}`.trim()],
    ["os", (p) => p.os],
    ["group", (p) => p.group?.name],
    ["status", (p) => p.status?.name],
    ["proxy", (p) => proxyText(p.proxy)],
    ["open on", (p) => p.lock?.deviceName],
  ]);

const matches = (p, flags) => {
  const q = str(flags, "search")?.toLowerCase();
  const group = str(flags, "group")?.toLowerCase();
  const tags = list(flags, "tag");
  if (q && !`${p.name} ${p.remark ?? ""} ${p.number}`.toLowerCase().includes(q)) return false;
  if (group && p.group?.id !== group && p.group?.name?.toLowerCase() !== group) return false;
  if (tags.length && !tags.every((t) => p.tags?.includes(t))) return false;
  return true;
};

/** Settings for a new profile from the flags (only what was given) */
export const profileInput = (flags) => {
  const input = {};
  const name = str(flags, "name");
  if (name) input.name = name;
  const os = str(flags, "os");
  if (os) {
    if (!OS.includes(os)) throw new UsageError(`--os must be one of ${OS.join(", ")}.`);
    input.os = { type: os };
  }
  const browser = str(flags, "browser");
  if (browser) {
    const type = BROWSERS[browser.toLowerCase()];
    if (!type) throw new UsageError("--browser must be dicecore (chromium) or dicefox (firefox).");
    input.browser = { type, ...(int(flags, "browser-version") ? { version: int(flags, "browser-version"), versionMode: "manual" } : {}) };
  }
  const group = str(flags, "group-id");
  if (group) input.groupId = group;
  const tags = list(flags, "tag");
  if (tags.length) input.tags = tags;
  const note = str(flags, "note");
  if (note) input.remark = note;
  const proxy = str(flags, "proxy");
  if (proxy) input.proxy = parseProxy(proxy, str(flags, "proxy-type"));
  const saved = str(flags, "saved-proxy");
  if (saved) input.proxy = { setting: "saved", savedProxyId: saved };
  return input;
};

/** @type {Record<string, Record<string, (ctx: Ctx) => Promise<void>>>} */
export const COMMANDS = {
  profiles: {
    async list(ctx) {
      const { profiles } = await ctx.cloud("GET", "/profiles");
      const shown = profiles.filter((p) => matches(p, ctx.flags));
      ctx.print(shown, () => profileRows(shown));
    },
    async get(ctx) {
      const id = await resolveProfile(ctx, need(ctx.args, 0, "the profile (id or #number)"));
      const pin = str(ctx.flags, "pin");
      if (pin) {
        const { token } = await ctx.cloud("POST", `/profiles/${id}/pin/verify`, { pin });
        const { profile } = await ctx.cloud("GET", `/profiles/${id}`, undefined, { "X-Profile-Unlock": token });
        return ctx.print(profile);
      }
      const { profile } = await ctx.cloud("GET", `/profiles/${id}`);
      ctx.print(profile);
    },
    async create(ctx) {
      const input = profileInput(ctx.flags);
      if (!input.name) throw new UsageError("Give the profile a --name.");
      const { profile } = await ctx.cloud("POST", "/profiles", input);
      ctx.print(profile, () => `Created #${profile.number} ${profile.name} (${profile.id})`);
    },
    async "bulk-create"(ctx) {
      const count = int(ctx.flags, "count");
      const namePattern = str(ctx.flags, "name") ?? "Profile {n}";
      if (!count || count < 1 || count > 500) throw new UsageError("--count must be 1–500.");
      const file = str(ctx.flags, "proxies");
      const proxies = file ? { mode: "list", list: await ctx.readText(file) } : { mode: "none" };
      const { name: _ignored, ...settings } = profileInput(ctx.flags);
      const body = { count, namePattern, proxies, settings, ...(str(ctx.flags, "template") ? { templateId: str(ctx.flags, "template") } : {}) };
      if (settings.groupId) body.groupId = settings.groupId;
      const r = await ctx.cloud("POST", "/profiles/bulk-create", body);
      ctx.print(r, () => {
        const lines = [`Created ${r.created.length} profile${r.created.length === 1 ? "" : "s"}.`];
        for (const f of r.failed ?? []) lines.push(`Not created: ${f.name ?? ""} ${f.error ?? f.message ?? ""}`.trim());
        return lines.join("\n");
      });
    },
    async delete(ctx) {
      if (!ctx.args.length) throw new UsageError("Name the profiles to delete (ids or #numbers).");
      const ids = [];
      for (const a of ctx.args) ids.push(await resolveProfile(ctx, a));
      const r = await ctx.cloud("POST", "/profiles/bulk-delete", { ids });
      ctx.print(r, () => `Moved ${r.deleted ?? ids.length} to the trash (restore them in the app or with "dicelogin profiles restore").`);
    },
    async restore(ctx) {
      if (!ctx.args.length) throw new UsageError("Name the profiles to restore (ids).");
      const r = await ctx.cloud("POST", "/profiles/trash/restore", { ids: ctx.args });
      ctx.print(r, () => `Restored ${r.restored ?? ctx.args.length}.`);
    },
    async start(ctx) {
      const id = await resolveProfile(ctx, need(ctx.args, 0, "the profile (id or #number)"));
      const headless = ctx.flags.headless === true;
      if (ctx.flags.local) {
        const pin = str(ctx.flags, "pin");
        const r = await ctx.local("POST", "/browser/start", { profile_id: id, headless, force: ctx.flags.force === true, ...(pin ? { pin } : {}) });
        return ctx.print(r, () => `${r.already_open ? "Already open" : "Started"} — ${r.protocol === "webDriverBiDi" ? "WebDriver BiDi" : "DevTools"}: ${r.ws_endpoint}`);
      }
      const device = str(ctx.flags, "device");
      const r = await ctx.cloud("POST", `/profiles/${id}/launch`, { ...(device ? { device_id: device } : {}), headless });
      ctx.print(r, () => `Sent to ${r.deviceName}.`);
    },
    async stop(ctx) {
      const id = await resolveProfile(ctx, need(ctx.args, 0, "the profile (id or #number)"));
      if (ctx.flags.local) {
        const r = await ctx.local("POST", "/browser/stop", { profile_id: id });
        return ctx.print(r, () => (r.stopped ? "Stopped." : "It wasn't open here."));
      }
      const device = str(ctx.flags, "device");
      const r = await ctx.cloud("POST", `/profiles/${id}/stop`, device ? { device_id: device } : {});
      ctx.print(r, () => `Sent to ${r.deviceName}.`);
    },
  },

  devices: {
    async list(ctx) {
      const { devices } = await ctx.cloud("GET", "/devices");
      ctx.print(devices, () =>
        table(devices, [
          ["id", (d) => d.deviceId],
          ["name", (d) => d.deviceName],
          ["person", (d) => d.userEmail],
          ["connected", (d) => ago(d.connectedAt)],
        ]),
      );
    },
  },

  groups: {
    async list(ctx) {
      const { groups } = await ctx.cloud("GET", "/groups");
      ctx.print(groups, () =>
        table(groups, [
          ["id", (g) => g.id],
          ["name", (g) => g.name],
          ["profiles", (g) => g._count?.profiles ?? g.profileCount ?? g.count],
        ]),
      );
    },
    async create(ctx) {
      const name = need(ctx.args, 0, "the group's name");
      const { group } = await ctx.cloud("POST", "/groups", { name, ...(str(ctx.flags, "color") ? { color: str(ctx.flags, "color") } : {}) });
      ctx.print(group, () => `Created group ${group.name} (${group.id})`);
    },
  },

  proxies: {
    async list(ctx) {
      const { proxies } = await ctx.cloud("GET", "/proxies");
      ctx.print(proxies, () =>
        table(proxies, [
          ["id", (p) => p.id],
          ["name", (p) => p.name],
          ["proxy", (p) => proxyText(p)],
          ["country", (p) => p.checkCountry],
          ["exit ip", (p) => p.checkIp],
          ["checked", (p) => (p.checkedAt ? `${p.checkStatus ?? ""} ${ago(p.checkedAt)}`.trim() : "")],
        ]),
      );
    },
    async import(ctx) {
      const text = await ctx.readText(need(ctx.args, 0, "a file with one proxy per line (or - for stdin)"));
      const r = await ctx.cloud("POST", "/proxies/import", { text, type: str(ctx.flags, "type") ?? "http", dryRun: ctx.flags["dry-run"] === true });
      ctx.print(r, () => (ctx.flags["dry-run"] ? `${r.valid ?? r.imported ?? 0} can be imported.` : `Imported ${r.imported ?? 0}.`) + (r.errors?.length ? `\n${r.errors.length} line${r.errors.length === 1 ? "" : "s"} couldn't be read.` : ""));
    },
    async check(ctx) {
      let ids = ctx.args;
      if (!ids.length || ctx.flags.all) ids = (await ctx.cloud("GET", "/proxies")).proxies.map((p) => p.id);
      if (!ids.length) throw new UsageError("No saved proxies.");
      const { proxies } = await ctx.cloud("POST", "/proxies/check", { ids: ids.slice(0, 500) });
      ctx.print(proxies, () =>
        table(proxies, [
          ["id", (p) => p.id],
          ["status", (p) => p.checkStatus],
          ["exit ip", (p) => p.checkIp],
          ["country", (p) => p.checkCountry],
          ["latency", (p) => (p.checkLatencyMs ? `${p.checkLatencyMs} ms` : "")],
          ["error", (p) => p.checkError],
        ]),
      );
    },
  },

  runs: {
    async list(ctx) {
      const { runs } = await ctx.cloud("GET", "/runs");
      ctx.print(runs, () =>
        table(runs, [
          ["id", (r) => r.id],
          ["name", (r) => r.name],
          ["kind", (r) => r.kind],
          ["profiles", (r) => r.total],
          ["progress", (r) => runProgress(r)],
          ["started", (r) => ago(r.createdAt)],
        ]),
      );
    },
    async get(ctx) {
      const { run } = await ctx.cloud("GET", `/runs/${need(ctx.args, 0, "the run id")}`);
      ctx.print(run);
    },
    async start(ctx) {
      const kind = str(ctx.flags, "kind") ?? (str(ctx.flags, "flow") ? "flow" : str(ctx.flags, "script") ? "script" : undefined);
      if (!kind || !["open", "close", "flow", "script", "cookies"].includes(kind)) throw new UsageError("--kind must be open, close, flow, script or cookies.");
      const refs = list(ctx.flags, "profiles");
      if (!refs.length) throw new UsageError("Give --profiles (ids or #numbers, comma separated).");
      const profileIds = [];
      for (const r of refs) profileIds.push(await resolveProfile(ctx, r));
      const body = { kind, profileIds };
      if (str(ctx.flags, "flow")) body.flowId = str(ctx.flags, "flow");
      if (str(ctx.flags, "script")) body.scriptName = str(ctx.flags, "script");
      if (str(ctx.flags, "device")) body.deviceId = str(ctx.flags, "device");
      const sites = list(ctx.flags, "sites");
      if (sites.length) body.params = { sites };
      const { run } = await ctx.cloud("POST", "/runs", body);
      ctx.print(run, () => `Run ${run.id} started on ${profileIds.length} profile${profileIds.length === 1 ? "" : "s"}.`);
    },
    async cancel(ctx) {
      const r = await ctx.cloud("POST", `/runs/${need(ctx.args, 0, "the run id")}/cancel`);
      ctx.print(r, () => "Cancelled what hadn't started.");
    },
  },

  flows: {
    async list(ctx) {
      const { flows } = await ctx.cloud("GET", "/flows");
      ctx.print(flows, () =>
        table(flows, [
          ["id", (f) => f.id],
          ["name", (f) => f.name],
          ["steps", (f) => (Array.isArray(f.steps) ? f.steps.length : "")],
          ["changed", (f) => ago(f.updatedAt)],
        ]),
      );
    },
  },

  usage: {
    async show(ctx) {
      const days = int(ctx.flags, "days") ?? 30;
      const r = await ctx.cloud("GET", `/usage?days=${days}`);
      ctx.print(r);
    },
  },

  /** Any cloud API call: dicelogin api GET /profiles, dicelogin api POST /groups --data '{"name":"Shops"}' */
  api: {
    async call(ctx) {
      const method = need(ctx.args, 0, "the method (GET, POST, PATCH, PUT, DELETE)").toUpperCase();
      if (!["GET", "POST", "PATCH", "PUT", "DELETE"].includes(method)) throw new UsageError("The method must be GET, POST, PATCH, PUT or DELETE.");
      const path = need(ctx.args, 1, "the path, like /profiles");
      if (!path.startsWith("/")) throw new UsageError("The path starts with /, like /profiles.");
      const data = str(ctx.flags, "data");
      let body;
      if (data !== undefined) {
        const text = data.startsWith("@") ? await ctx.readText(data.slice(1)) : data;
        try {
          body = JSON.parse(text);
        } catch {
          throw new UsageError("--data must be JSON (or @file.json).");
        }
      }
      const call = ctx.flags.local ? ctx.local : ctx.cloud;
      ctx.print(await call(method, path, body));
    },
  },
};

/** The default action of a topic when none is given */
export const DEFAULT_ACTION = { profiles: "list", devices: "list", groups: "list", proxies: "list", runs: "list", flows: "list", usage: "show", api: "call" };

export const readTextFrom = (stdin) => async (source) => {
  if (source === "-") {
    let s = "";
    for await (const chunk of stdin) s += chunk;
    return s;
  }
  try {
    return fs.readFileSync(source, "utf8");
  } catch {
    throw new UsageError(`Can't read the file ${source}.`);
  }
};
