import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_EDIT, assertProfilesVisible, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { PROXY_TYPES } from "./savedProxy.parse.js";
import {
  assignSavedProxy,
  checkSavedProxies,
  createSavedProxy,
  deleteSavedProxies,
  getSavedProxy,
  importSavedProxies,
  listSavedProxies,
  updateSavedProxy,
} from "./savedProxy.service.js";
import { audit } from "../audit/audit.service.js";

// Proxies page — /api/proxies

const proxySchema = z.object({
  name: z.string().trim().max(100).optional(),
  type: z.enum(PROXY_TYPES),
  host: z
    .string()
    .trim()
    .min(1, "Host is required")
    .max(255)
    .regex(/^(?:[a-zA-Z0-9-]+\.)*[a-zA-Z0-9-]+$/, "Invalid host"),
  port: z.coerce.number().int("Invalid port").min(1, "Invalid port").max(65535, "Invalid port"),
  username: z.string().max(255).nullish(),
  // an SSH proxy's password may be a private key
  password: z.string().max(8000).nullish(),
  changeIpUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((v) => !v || /^https?:\/\//i.test(v), "Refresh URL must start with http:// or https://")
    .nullish(),
  remark: z.string().max(500).optional(),
});

const idsSchema = z.object({ ids: z.array(z.string()).min(1).max(500) });
const importSchema = z.object({
  text: z.string().max(900_000, "The list is too long — split it into smaller files."),
  type: z.enum(PROXY_TYPES).default("http"),
  dryRun: z.boolean().optional(),
});
const assignSchema = z.object({ profileIds: z.array(z.string()).min(1).max(500) });

const uid = (req: Request) => req.ws!.ownerId;
const pid = (req: Request) => String(req.params.id);

const router: ExpressRouter = Router();
// Proxies — Owner, Admin, Manager (Member শুধু profile খোলেন; proxy profile-এর সাথেই আসে)
router.use(isAuth, withWorkspace, requireRole(...CAN_EDIT));

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, proxies: await listSavedProxies(uid(req)) });
  }),
);

router.post(
  "/",
  validateBody(proxySchema),
  asyncHandler(async (req, res) => {
    const proxy = await createSavedProxy(uid(req), req.body);
    audit(req, "proxy.create", { type: "proxy", id: proxy.id, name: proxy.name || `${proxy.host}:${proxy.port}` });
    res.status(201).json({ success: true, proxy });
  }),
);

// { text, type, dryRun? } — dryRun হলে শুধু কতগুলো ঠিক আছে জানায়
router.post(
  "/import",
  validateBody(importSchema),
  asyncHandler(async (req, res) => {
    const { text, type, dryRun } = req.body as z.infer<typeof importSchema>;
    const result = await importSavedProxies(uid(req), text, type, !!dryRun);
    if (!dryRun && result.imported) {
      audit(req, "proxy.import", { type: "proxy", name: `${result.imported} proxies` }, { count: result.imported });
    }
    res.json({ success: true, ...result });
  }),
);

router.post(
  "/bulk-delete",
  validateBody(idsSchema),
  asyncHandler(async (req, res) => {
    const result = await deleteSavedProxies(uid(req), req.body.ids);
    if (result.deleted) {
      audit(req, "proxy.delete", { type: "proxy", name: result.deleted === 1 ? "1 proxy" : `${result.deleted} proxies` }, { count: result.deleted });
    }
    res.json({ success: true, ...result });
  }),
);

router.post(
  "/check",
  validateBody(idsSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, proxies: await checkSavedProxies(uid(req), req.body.ids) });
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, proxy: await getSavedProxy(uid(req), pid(req)) });
  }),
);

router.patch(
  "/:id",
  validateBody(proxySchema),
  asyncHandler(async (req, res) => {
    const proxy = await updateSavedProxy(uid(req), pid(req), req.body);
    audit(req, "proxy.update", { type: "proxy", id: proxy.id, name: proxy.name || `${proxy.host}:${proxy.port}` });
    res.json({ success: true, proxy });
  }),
);

router.post(
  "/:id/assign",
  validateBody(assignSchema),
  asyncHandler(async (req, res) => {
    await assertProfilesVisible(req.ws!, req.body.profileIds);
    const result = await assignSavedProxy(uid(req), pid(req), req.body.profileIds);
    const p = await getSavedProxy(uid(req), pid(req));
    audit(req, "proxy.assign", { type: "proxy", id: p.id, name: p.name || `${p.host}:${p.port}` }, { profiles: result.assigned });
    res.json({ success: true, ...result });
  }),
);

export default router;
