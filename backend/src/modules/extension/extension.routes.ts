import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { audit } from "../audit/audit.service.js";
import { ENGINES, addExtension, listExtensions, removeExtension, updateExtension } from "./extension.service.js";

// Extension center — /api/extensions (দেখা: সবাই; বদলানো: Owner / Admin)

const addSchema = z.object({
  engine: z.enum(ENGINES),
  storeId: z.string().trim().min(2).max(100),
  name: z.string().trim().min(1).max(120),
  version: z.string().trim().max(40).optional(),
  enabled: z.boolean().optional(),
  allGroups: z.boolean().optional(),
  groupIds: z.array(z.string()).max(500).optional(),
});
const updateSchema = z.object({
  enabled: z.boolean().optional(),
  allGroups: z.boolean().optional(),
  groupIds: z.array(z.string()).max(500).optional(),
  name: z.string().trim().min(1).max(120).optional(),
  version: z.string().trim().max(40).optional(),
});

const eid = (req: Request) => String(req.params.id);
const where = (allGroups: boolean, groups: { name: string }[]) => (allGroups ? "all groups" : groups.map((g) => g.name).join(", ") || "no groups");

const router: ExpressRouter = Router();
router.use(isAuth, withWorkspace);
const manage = requireRole(...CAN_MANAGE);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, extensions: await listExtensions(req.ws!) });
  }),
);

router.post(
  "/",
  manage,
  validateBody(addSchema),
  asyncHandler(async (req, res) => {
    const ext = await addExtension(req.ws!, req.user!.email, req.body);
    audit(req, "extension.add", { type: "extension", id: ext.id, name: ext.name }, { browser: ext.engine, in: where(ext.allGroups, ext.groups) });
    res.status(201).json({ success: true, extension: ext });
  }),
);

router.patch(
  "/:id",
  manage,
  validateBody(updateSchema),
  asyncHandler(async (req, res) => {
    const ext = await updateExtension(req.ws!, eid(req), req.body);
    audit(req, "extension.update", { type: "extension", id: ext.id, name: ext.name }, {
      enabled: ext.enabled,
      in: where(ext.allGroups, ext.groups),
    });
    res.json({ success: true, extension: ext });
  }),
);

router.delete(
  "/:id",
  manage,
  asyncHandler(async (req, res) => {
    const ext = await removeExtension(req.ws!, eid(req));
    audit(req, "extension.remove", { type: "extension", id: ext.id, name: ext.name });
    res.json({ success: true, removed: true });
  }),
);

export default router;
