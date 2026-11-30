import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { GROUP_COLORS, createGroup, deleteGroup, findOwnedGroup, listGroups, updateGroup } from "./group.service.js";
import { audit } from "../audit/audit.service.js";

// Groups page — /api/groups

const groupSchema = z.object({
  name: z.string().trim().min(1, "Give the group a name").max(60, "Use at most 60 characters"),
  color: z.enum(GROUP_COLORS).optional(),
  remark: z.string().trim().max(300).optional(),
});

const uid = (req: Request) => req.ws!.ownerId;
const gid = (req: Request) => String(req.params.id);

const router: ExpressRouter = Router();
router.use(isAuth, withWorkspace);
const manage = requireRole(...CAN_MANAGE); // group তৈরি / বদল / মোছা — Owner, Admin

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const ws = req.ws!;
    const { groups, ungrouped } = await listGroups(uid(req));
    // Manager / Member শুধু নিজের group-গুলো দেখেন
    res.json({
      success: true,
      groups: ws.groupIds === null ? groups : groups.filter((g) => ws.groupIds!.includes(g.id)),
      ungrouped: ws.groupIds === null ? ungrouped : 0,
    });
  }),
);

router.post(
  "/",
  manage,
  validateBody(groupSchema),
  asyncHandler(async (req, res) => {
    const group = await createGroup(uid(req), req.body);
    audit(req, "group.create", { type: "group", id: group.id, name: group.name });
    res.status(201).json({ success: true, group });
  }),
);

router.patch(
  "/:id",
  manage,
  validateBody(groupSchema),
  asyncHandler(async (req, res) => {
    const before = await findOwnedGroup(uid(req), gid(req));
    const group = await updateGroup(uid(req), gid(req), req.body);
    audit(
      req,
      "group.update",
      { type: "group", id: group.id, name: group.name },
      before.name !== group.name ? { renamedFrom: before.name } : undefined,
    );
    res.json({ success: true, group });
  }),
);

router.delete(
  "/:id",
  manage,
  asyncHandler(async (req, res) => {
    const before = await findOwnedGroup(uid(req), gid(req));
    const result = await deleteGroup(uid(req), gid(req));
    audit(req, "group.delete", { type: "group", id: before.id, name: before.name });
    res.json({ success: true, ...result });
  }),
);

export default router;
