import { Router, type Router as ExpressRouter } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { GROUP_COLORS } from "../group/group.service.js";
import { audit } from "../audit/audit.service.js";
import { createStatus, deleteStatus, listStatuses, updateStatus } from "./status.service.js";

// Profile statuses — /api/statuses. Setting one on profiles: POST /api/profiles/bulk-update { ids, statusId }

const statusSchema = z.object({
  name: z.string().trim().min(1, "Give the status a name").max(30, "Use at most 30 characters"),
  color: z.enum(GROUP_COLORS).optional(),
});

const router: ExpressRouter = Router();
router.use(isAuth, withWorkspace);
const manage = requireRole(...CAN_MANAGE);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, statuses: await listStatuses(req.ws!.ownerId) });
  }),
);

router.post(
  "/",
  manage,
  validateBody(statusSchema),
  asyncHandler(async (req, res) => {
    const status = await createStatus(req.ws!.ownerId, req.body);
    audit(req, "status.create", { type: "status", id: status.id, name: status.name });
    res.status(201).json({ success: true, status });
  }),
);

router.patch(
  "/:id",
  manage,
  validateBody(statusSchema),
  asyncHandler(async (req, res) => {
    const status = await updateStatus(req.ws!.ownerId, String(req.params.id), req.body);
    audit(req, "status.update", { type: "status", id: status.id, name: status.name });
    res.json({ success: true, status });
  }),
);

router.delete(
  "/:id",
  manage,
  asyncHandler(async (req, res) => {
    const status = await deleteStatus(req.ws!.ownerId, String(req.params.id));
    audit(req, "status.delete", { type: "status", id: status.id, name: status.name });
    res.json({ success: true });
  }),
);

export default router;
