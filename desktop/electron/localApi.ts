// Local API — নিজের script (Puppeteer / Playwright) দিয়ে profile খোলা / বন্ধ করা।
// শুধু 127.0.0.1-এ, API key লাগে, Settings থেকে চালু করতে হয় (শুরুতে বন্ধ)।
// Backend-এর কাজ (profile list, lock, secret সহ profile) app-এর window করে — সেখানে user login করা,
// team permission আর token সেখানেই থাকে; এখানে শুধু HTTP ↔ window সেতু ও browser চালানো।
import { app, BrowserWindow, ipcMain, type IpcMainInvokeEvent } from "electron";
import crypto from "crypto";
import fs from "fs";
import http from "http";
import path from "path";
import { isTrustedSender } from "./origins";
import { automationOf, isProfileRunning, runningIds, stopProfile } from "./launcher";
import { handleMcp, type McpDeps } from "./mcp";

type LocalApiSettings = { enabled: boolean; port: number; key: string };
type LocalApiInfo = LocalApiSettings & { running: boolean; error: string | null };

const DEFAULT_PORT = 17900;
const ID_RE = /^[a-z0-9]{10,40}$/i;

const file = () => path.join(app.getPath("userData"), "local-api.json");
const newKey = () => crypto.randomBytes(24).toString("base64url");

const readSettings = (): LocalApiSettings => {
  try {
    const s = JSON.parse(fs.readFileSync(file(), "utf8")) as Partial<LocalApiSettings>;
    return {
      enabled: s.enabled === true,
      port: Number.isInteger(s.port) && s.port! >= 1024 && s.port! <= 65535 ? s.port! : DEFAULT_PORT,
      key: typeof s.key === "string" && s.key.length >= 20 ? s.key : newKey(),
    };
  } catch {
    return { enabled: false, port: DEFAULT_PORT, key: newKey() };
  }
};
const writeSettings = (s: LocalApiSettings) => fs.writeFileSync(file(), JSON.stringify(s, null, 2), { mode: 0o600 });

let settings: LocalApiSettings;
let server: http.Server | null = null;
let serverError: string | null = null;

// ─── App window-এর সাথে সেতু ─────────────────────────────────

let rendererReady = false;
const pending = new Map<string, { resolve: (v: unknown) => void; reject: (e: ApiError) => void; timer: NodeJS.Timeout }>();

class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}

const askApp = (op: string, args: Record<string, unknown> = {}) =>
  new Promise<unknown>((resolve, reject) => {
    const win = BrowserWindow.getAllWindows()[0];
    if (!win || !rendererReady) {
      reject(new ApiError(503, "APP_NOT_READY", "Open DiceLogin and sign in first."));
      return;
    }
    const id = crypto.randomUUID();
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new ApiError(504, "TIMEOUT", "DiceLogin did not answer in time."));
    }, 90_000);
    pending.set(id, { resolve, reject, timer });
    win.webContents.send("local-api:request", { id, op, args });
  });

// ─── HTTP ────────────────────────────────────────────────────

const send = (res: http.ServerResponse, status: number, body: unknown) => {
  const json = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
  res.end(json);
};
const fail = (res: http.ServerResponse, err: ApiError) =>
  send(res, err.status, { success: false, error: { code: err.code, message: err.message } });

const readBody = (req: http.IncomingMessage, limit = 64 * 1024) =>
  new Promise<Record<string, unknown>>((resolve, reject) => {
    let size = 0;
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => {
      size += c.length;
      if (size > limit) {
        reject(new ApiError(413, "TOO_LARGE", "Request body is too large."));
        req.destroy();
      } else chunks.push(c);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
        resolve(parsed && typeof parsed === "object" ? parsed : {});
      } catch {
        reject(new ApiError(400, "BAD_JSON", "The request body is not valid JSON."));
      }
    });
    req.on("error", reject);
  });

const keyMatches = (given: string) => {
  const a = Buffer.from(given);
  const b = Buffer.from(settings.key);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const profileIdOf = (v: unknown) => {
  if (typeof v !== "string" || !ID_RE.test(v)) throw new ApiError(400, "INVALID_PROFILE_ID", "profile_id is missing or invalid.");
  return v;
};

/**
 * Create / change / delete through the signed-in app (the same rules as in the app: your role in the
 * team, plan limits, PINs). Only these routes are passed on.
 */
const FORWARD = [
  "POST /profiles",
  "GET /profiles/:id",
  "PATCH /profiles/:id",
  "DELETE /profiles/:id",
  "GET /profiles/:id/activity",
  "GET /groups",
  "POST /groups",
  "PATCH /groups/:id",
  "DELETE /groups/:id",
  "GET /proxies",
  "POST /proxies",
  "PATCH /proxies/:id",
  "POST /proxies/bulk-delete",
];

/** "/profiles/abc…" for "PATCH /api/v1/profiles/abc…" if that route is passed on, else null */
export const forwardPath = (method: string, pathname: string) => {
  const parts = pathname.split("/").filter(Boolean);
  if (parts[0] !== "api" || parts[1] !== "v1") return null;
  const rest = parts.slice(2);
  for (const route of FORWARD) {
    const [m, pattern] = route.split(" ");
    const want = pattern.split("/").filter(Boolean);
    if (m !== method || want.length !== rest.length) continue;
    if (want.every((w, i) => (w === ":id" ? ID_RE.test(rest[i]) : w === rest[i]))) return "/" + rest.join("/");
  }
  return null;
};

type Started = { wsEndpoint: string; debugPort: number; protocol: "cdp" | "webDriverBiDi"; already_open?: boolean };

/** Open a profile for automation through the app (lock, PIN, team rules), or give the one already open */
const startForAutomation = async (id: string, opts: { force?: boolean; headless?: boolean; pin?: string }): Promise<Started> => {
  const existing = automationOf(id);
  if (existing) return { ...existing, already_open: true };
  if (isProfileRunning(id)) {
    throw new ApiError(409, "OPEN_WITHOUT_AUTOMATION", "This profile is open in DiceLogin without automation. Stop it first.");
  }
  return (await askApp("start", {
    profileId: id,
    force: opts.force === true,
    headless: opts.headless === true,
    ...(opts.pin ? { pin: opts.pin.slice(0, 20) } : {}),
  })) as Started;
};

const mcpDeps = (): McpDeps => ({
  version: app.getVersion(),
  listProfiles: (q, group) => askApp("profiles", { q, group }),
  start: (id, headless) => startForAutomation(id, { headless }),
  stop: async (id) => {
    if (!isProfileRunning(id)) return false;
    await stopProfile(id);
    return true;
  },
  running: () => runningIds().map((id) => ({ profile_id: id, automation: !!automationOf(id) })),
  automationOf,
});

const handle = async (req: http.IncomingMessage, res: http.ServerResponse) => {
  // Website থেকে ডাকা আটকানো: browser সবসময় Origin পাঠায়; Host দিয়ে DNS-rebinding আটকানো
  if (req.headers.origin) return fail(res, new ApiError(403, "FORBIDDEN", "Browsers can't call the Local API."));
  const host = (req.headers.host ?? "").toLowerCase();
  if (host !== `127.0.0.1:${settings.port}` && host !== `localhost:${settings.port}`) {
    return fail(res, new ApiError(403, "FORBIDDEN", "Use http://127.0.0.1:" + settings.port));
  }
  const auth = req.headers.authorization?.startsWith("Bearer ") ? req.headers.authorization.slice(7) : req.headers["x-api-key"];
  if (typeof auth !== "string" || !keyMatches(auth.trim())) {
    return fail(res, new ApiError(401, "UNAUTHORIZED", "Missing or wrong API key (Settings → Local API)."));
  }

  const url = new URL(req.url ?? "/", `http://127.0.0.1:${settings.port}`);
  const route = `${req.method} ${url.pathname.replace(/\/+$/, "")}`;

  // MCP for AI agents — one JSON-RPC message per POST, no streams
  if (url.pathname.replace(/\/+$/, "") === "/mcp") {
    if (req.method !== "POST") {
      res.writeHead(405, { Allow: "POST" });
      return res.end();
    }
    const answer = await handleMcp(await readBody(req, 1024 * 1024).catch((e) => (e instanceof ApiError && e.code === "BAD_JSON" ? null : Promise.reject(e))), mcpDeps());
    if (!answer) {
      res.writeHead(202);
      return res.end();
    }
    return send(res, 200, answer);
  }

  const forwardTo = forwardPath(req.method ?? "", url.pathname);
  if (forwardTo) {
    const body = req.method === "GET" || req.method === "DELETE" ? undefined : await readBody(req, 4 * 1024 * 1024);
    const data = await askApp("api", { method: req.method, path: forwardTo, body });
    return send(res, req.method === "POST" ? 201 : 200, { success: true, data });
  }

  switch (route) {
    case "GET /api/v1/status":
      return send(res, 200, { success: true, data: { app: "DiceLogin", version: app.getVersion(), signedIn: rendererReady } });

    case "GET /api/v1/profiles": {
      const data = await askApp("profiles", { group: url.searchParams.get("group"), q: url.searchParams.get("q") });
      return send(res, 200, { success: true, data });
    }

    case "POST /api/v1/browser/start": {
      const body = await readBody(req);
      const id = profileIdOf(body.profile_id);
      const result = await startForAutomation(id, {
        force: body.force === true,
        headless: body.headless === true,
        pin: typeof body.pin === "string" ? body.pin : undefined,
      });
      if (result.already_open) {
        return send(res, 200, {
          success: true,
          data: { profile_id: id, ws_endpoint: result.wsEndpoint, debug_port: result.debugPort, protocol: result.protocol, already_open: true },
        });
      }
      return send(res, 200, {
        success: true,
        data: { profile_id: id, ws_endpoint: result.wsEndpoint, debug_port: result.debugPort, protocol: result.protocol, headless: body.headless === true },
      });
    }

    case "POST /api/v1/browser/stop": {
      const body = await readBody(req);
      const id = profileIdOf(body.profile_id);
      if (!isProfileRunning(id)) return send(res, 200, { success: true, data: { profile_id: id, stopped: false } });
      await stopProfile(id); // app "stopped" event পেয়ে lock ছাড়ে
      return send(res, 200, { success: true, data: { profile_id: id, stopped: true } });
    }

    case "GET /api/v1/browser/status": {
      const id = profileIdOf(url.searchParams.get("profile_id"));
      const a = automationOf(id);
      return send(res, 200, {
        success: true,
        data: { profile_id: id, running: isProfileRunning(id), ws_endpoint: a?.wsEndpoint ?? null, debug_port: a?.debugPort ?? null, protocol: a?.protocol ?? null },
      });
    }

    default:
      throw new ApiError(404, "NOT_FOUND", `No such endpoint: ${route}`);
  }
};

const start = () =>
  new Promise<void>((resolve) => {
    serverError = null;
    const s = http.createServer((req, res) => {
      handle(req, res).catch((err) => {
        if (err instanceof ApiError) fail(res, err);
        else fail(res, new ApiError(500, "ERROR", (err as Error)?.message || "Something went wrong."));
      });
    });
    s.once("error", (err: NodeJS.ErrnoException) => {
      serverError = err.code === "EADDRINUSE" ? `Port ${settings.port} is already used by another program.` : err.message;
      server = null;
      resolve();
    });
    s.listen(settings.port, "127.0.0.1", () => {
      server = s;
      resolve();
    });
  });

const stopServer = () =>
  new Promise<void>((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
    server.closeAllConnections?.();
    server = null;
  });

const apply = async () => {
  await stopServer();
  serverError = null;
  if (settings.enabled) await start();
};

const info = (): LocalApiInfo => ({ ...settings, running: !!server, error: serverError });

// ─── IPC ─────────────────────────────────────────────────────

const guard =
  <T>(fn: (event: IpcMainInvokeEvent, ...args: unknown[]) => Promise<T> | T) =>
  async (event: IpcMainInvokeEvent, ...args: unknown[]) =>
    isTrustedSender(event) ? fn(event, ...args) : null;

export function registerLocalApi() {
  settings = readSettings();
  writeSettings(settings); // প্রথমবার key তৈরি হলে রাখা
  void apply();

  ipcMain.handle("local-api:get", guard(() => info()));
  ipcMain.handle(
    "local-api:set",
    guard(async (_e, raw) => {
      const next = raw as Partial<LocalApiSettings>;
      if (typeof next.enabled === "boolean") settings.enabled = next.enabled;
      if (Number.isInteger(next.port) && next.port! >= 1024 && next.port! <= 65535) settings.port = next.port!;
      writeSettings(settings);
      await apply();
      return info();
    }),
  );
  ipcMain.handle(
    "local-api:regenerate",
    guard(async () => {
      settings.key = newKey();
      writeSettings(settings);
      return info();
    }),
  );

  // App window জানায় সে প্রস্তুত (login করা) কি না, আর কাজের উত্তর দেয়
  ipcMain.on("local-api:ready", (event, ready: unknown) => {
    if (isTrustedSender(event)) rendererReady = ready === true;
  });
  ipcMain.on("local-api:reply", (event, id: unknown, result: unknown) => {
    if (!isTrustedSender(event) || typeof id !== "string") return;
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    clearTimeout(p.timer);
    const r = result as { ok: boolean; data?: unknown; status?: number; code?: string; error?: string };
    if (r?.ok) p.resolve(r.data);
    else p.reject(new ApiError(r?.status ?? 400, r?.code ?? "FAILED", r?.error ?? "The request failed."));
  });

  app.on("before-quit", () => void stopServer());
}
