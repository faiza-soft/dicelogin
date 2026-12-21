import { Router, type NextFunction, type Request, type Response, type Router as ExpressRouter, type RequestHandler } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, assertProfilesVisible, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { isDesktopClient, readAccessToken } from "../../shared/utils/authTransport.js";
import AppError from "../../shared/errors/AppError.js";
import { audit } from "../audit/audit.service.js";
import { securityAlert } from "../account/security.service.js";
import { SCOPES, authenticateKey, createKey, listKeys, looksLikeApiKey, revokeKey, takeRequest } from "./apiKey.service.js";
import { EVENTS, createWebhook, deleteWebhook, listDeliveries, listWebhooks, pingWebhook, updateWebhook } from "./webhook.service.js";
import { RESULTS, SOURCES, profileActivity, recordLaunchEvent } from "./launch.service.js";
import { connectedDevices, openStream, sendCommand } from "./remote.service.js";

const pid = (req: Request) => String(req.params.id);

// ─── API keys — /api/api-keys (owner and admins, signed in) ───
export const apiKeysRouter: ExpressRouter = Router();
apiKeysRouter.use(isAuth, withWorkspace, requireRole(...CAN_MANAGE));

apiKeysRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, keys: await listKeys(req.ws!.ownerId), scopes: SCOPES });
  }),
);
apiKeysRouter.post(
  "/",
  validateBody(
    z.object({
      name: z.string().trim().min(1, "Give the key a name").max(60),
      scopes: z.array(z.enum(SCOPES)).min(1, "Choose at least one permission"),
      expiresInDays: z.number().int().min(1).max(3650).nullable().optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    const { key, apiKey } = await createKey(req.ws!.ownerId, req.user!.email, req.body);
    audit(req, "apikey.create", { type: "apikey", id: apiKey.id, name: apiKey.name }, { scopes: apiKey.scopes });
    securityAlert(req.ws!.ownerId, "api_key_created", { Name: apiKey.name, "Created by": req.user!.email, Permissions: apiKey.scopes.join(", ") });
    res.status(201).json({ success: true, key, apiKey });
  }),
);
apiKeysRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    const k = await revokeKey(req.ws!.ownerId, pid(req));
    audit(req, "apikey.revoke", { type: "apikey", id: k.id, name: k.name });
    res.json({ success: true });
  }),
);

// ─── Webhooks — /api/webhooks (signed in, owner/admins) and /api/v1/webhooks (API key) ───
const webhookSchema = z.object({
  url: z.string().trim().min(8).max(2000),
  events: z.array(z.enum(EVENTS)).min(1, "Choose at least one event"),
});

export const webhooksRouter: ExpressRouter = Router();
webhooksRouter.use(isAuth, withWorkspace, requireRole(...CAN_MANAGE));
webhooksRouter.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, webhooks: await listWebhooks(req.ws!.ownerId), events: EVENTS });
  }),
);
webhooksRouter.post(
  "/",
  validateBody(webhookSchema),
  asyncHandler(async (req, res) => {
    const { webhook, secret } = await createWebhook(req.ws!.ownerId, req.user!.email, req.body);
    audit(req, "webhook.create", { type: "webhook", id: webhook.id, name: webhook.url }, { events: webhook.events });
    res.status(201).json({ success: true, webhook, secret });
  }),
);
webhooksRouter.patch(
  "/:id",
  validateBody(webhookSchema.partial().extend({ active: z.boolean().optional() })),
  asyncHandler(async (req, res) => {
    const webhook = await updateWebhook(req.ws!.ownerId, pid(req), req.body);
    audit(req, "webhook.update", { type: "webhook", id: webhook.id, name: webhook.url }, { active: webhook.active });
    res.json({ success: true, webhook });
  }),
);
webhooksRouter.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    await deleteWebhook(req.ws!.ownerId, pid(req));
    audit(req, "webhook.delete", { type: "webhook", id: pid(req) });
    res.json({ success: true });
  }),
);
webhooksRouter.post(
  "/:id/test",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await pingWebhook(req.ws!.ownerId, pid(req))) });
  }),
);
webhooksRouter.get(
  "/:id/deliveries",
  asyncHandler(async (req, res) => {
    res.json({ success: true, deliveries: await listDeliveries(req.ws!.ownerId, pid(req)) });
  }),
);

// ─── Launch log — on /api/profiles/:id/… ───
export const launchEventHandler: RequestHandler[] = [
  validateBody(
    z.object({
      source: z.enum(SOURCES).default("app"),
      result: z.enum(RESULTS),
      error: z.string().max(2000).nullable().optional(),
      durationMs: z.number().int().min(0).max(30 * 86400_000).nullable().optional(),
      headless: z.boolean().optional(),
      deviceName: z.string().max(80).optional(),
      fromIp: z.string().max(64).optional(),
      toIp: z.string().max(64).optional(),
    }),
  ),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, [pid(req)]);
    await recordLaunchEvent(req.ws!.ownerId, req.user!.email, pid(req), req.body);
    res.status(201).json({ success: true });
  }),
];

export const activityHandler: RequestHandler = asyncHandler(async (req, res) => {
  await assertProfilesVisible(req.ws!, [pid(req)]);
  res.json({ success: true, items: await profileActivity(req.ws!.ownerId, pid(req)) });
});

// ─── Remote control stream — /api/devices/stream (the desktop app) ───
export const devicesRouter: ExpressRouter = Router();
devicesRouter.get(
  "/stream",
  isAuth,
  withWorkspace,
  (req: Request, res: Response, next: NextFunction) => {
    if (!isDesktopClient(req)) return next(new AppError("Only the DiceLogin app can be remote controlled.", 403, "DESKTOP_ONLY"));
    const deviceId = typeof req.query.deviceId === "string" ? req.query.deviceId : "";
    if (!/^[a-zA-Z0-9-]{8,64}$/.test(deviceId)) return next(new AppError("Unknown device.", 400, "INVALID_DEVICE"));
    const deviceName = typeof req.query.deviceName === "string" && req.query.deviceName.trim() ? req.query.deviceName.trim().slice(0, 80) : "DiceLogin app";
    openStream({ userId: req.user!.id, userEmail: req.user!.email, ownerId: req.ws!.ownerId, deviceId, deviceName }, res);
  },
);

// ─── Cloud REST API — /api/v1 (API keys) ───

/** "Authorization: Bearer dl_live_…" → req.user (the owner), req.apiKey; per-key rate limit */
const apiKeyAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const token = req.get("authorization")?.startsWith("Bearer ") ? readAccessToken(req) : undefined;
    if (!token || !looksLikeApiKey(token)) {
      throw new AppError('Send your API key as "Authorization: Bearer dl_live_…".', 401, "API_KEY_REQUIRED");
    }
    const { key, owner, rpm } = await authenticateKey(token, req.ip ?? null);
    const limit = takeRequest(key.id, rpm);
    res.setHeader("X-RateLimit-Limit", String(rpm));
    res.setHeader("X-RateLimit-Remaining", String(limit.remaining));
    res.setHeader("X-RateLimit-Reset", String(limit.resetSec));
    if (!limit.ok) {
      res.setHeader("Retry-After", String(limit.resetSec));
      throw new AppError(`Too many requests — this key may make ${rpm} a minute.`, 429, "RATE_LIMITED");
    }
    req.apiKey = { id: key.id, name: key.name, scopes: key.scopes };
    // the audit log shows which key did it
    req.user = { id: owner.id, email: `${owner.email} (API key "${key.name}")`, role: "USER" };
    next();
  } catch (err) {
    next(err);
  }
};

const needScope = (scope: string) => (req: Request, _res: Response, next: NextFunction) =>
  req.apiKey?.scopes.includes(scope) ? next() : next(new AppError(`This API key doesn't have the "${scope}" permission.`, 403, "MISSING_SCOPE"));

/** GET → area:read, anything else → area:write */
const readWrite = (area: string) => (req: Request, res: Response, next: NextFunction) =>
  needScope(`${area}:${req.method === "GET" || req.method === "HEAD" ? "read" : "write"}`)(req, res, next);

export const buildV1Router = (mounts: {
  profiles: ExpressRouter;
  groups: ExpressRouter;
  statuses: ExpressRouter;
  proxies: ExpressRouter;
  proxyCheck: ExpressRouter;
  templates: ExpressRouter;
  usage: ExpressRouter;
  runs: ExpressRouter;
  flows: ExpressRouter;
  schedules: ExpressRouter;
  openapi: RequestHandler;
  maintenance: RequestHandler;
}) => {
  const v1: ExpressRouter = Router();
  v1.get("/openapi.json", mounts.openapi);
  v1.use(apiKeyAuth, mounts.maintenance, withWorkspace);

  v1.get(
    "/devices",
    needScope("launch"),
    asyncHandler(async (req, res) => {
      res.json({ success: true, devices: connectedDevices(req.ws!.ownerId) });
    }),
  );
  const commandSchema = z.object({ device_id: z.string().max(64).optional(), headless: z.boolean().optional() });
  v1.post(
    "/profiles/:id/launch",
    needScope("launch"),
    validateBody(commandSchema),
    asyncHandler(async (req, res) => {
      const r = await sendCommand(req.ws!.ownerId, pid(req), "launch", { deviceId: req.body.device_id, headless: req.body.headless });
      audit(req, "profile.remote_launch", { type: "profile", id: pid(req) }, { device: r.deviceName });
      res.status(202).json({ success: true, ...r });
    }),
  );
  v1.post(
    "/profiles/:id/stop",
    needScope("launch"),
    validateBody(commandSchema),
    asyncHandler(async (req, res) => {
      const r = await sendCommand(req.ws!.ownerId, pid(req), "stop", { deviceId: req.body.device_id });
      res.status(202).json({ success: true, ...r });
    }),
  );

  // what the DiceLogin app reports about itself (locks, opens, launch results) — not for API keys,
  // or a key could show a profile as open, or send made-up opens to the activity log and webhooks
  v1.all(
    ["/profiles/locks/heartbeat", "/profiles/:id/lock", "/profiles/:id/unlock", "/profiles/:id/opened", "/profiles/:id/launch-events", "/profiles/:id/cookies-event", "/profiles/:id/favorite", "/profiles/quick", "/profiles/quick/discard"],
    (_req, _res, next) => next(new AppError("Not available with an API key.", 404, "NOT_FOUND")),
  );
  v1.use("/profiles", readWrite("profiles"), mounts.profiles);
  v1.use("/templates", readWrite("profiles"), mounts.templates);
  v1.use("/usage", needScope("profiles:read"), mounts.usage);
  v1.use("/statuses", readWrite("profiles"), mounts.statuses);
  v1.use("/groups", readWrite("groups"), mounts.groups);
  // checking a proxy changes nothing — read permission is enough
  v1.use("/proxies", readWrite("proxies"), mounts.proxies);
  v1.use("/proxy", needScope("proxies:read"), mounts.proxyCheck);
  v1.use("/webhooks", needScope("webhooks"), webhooksRouter);
  // automation workloads: run flows / scripts / opens on your computers
  v1.use("/runs", needScope("launch"), mounts.runs);
  v1.use("/flows", needScope("launch"), mounts.flows);
  v1.use("/schedules", needScope("launch"), mounts.schedules);
  return v1;
};
