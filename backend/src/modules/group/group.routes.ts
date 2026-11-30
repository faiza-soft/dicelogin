import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { GROUP_COLORS, createGroup, deleteGroup, listGroups, updateGroup } from "./group.service.js";

// Groups page — /api/groups

const groupSchema = z.object({
  name: z.string().trim().min(1, "Give the group a name").max(60, "Use at most 60 characters"),
  color: z.enum(GROUP_COLORS).optional(),
  remark: z.string().trim().max(300).optional(),
});

const uid = (req: Request) => req.user!.id;
const gid = (req: Request) => String(req.params.id);

const router: ExpressRouter = Router();
router.use(isAuth);

router.get(
  "/",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await listGroups(uid(req))) });
  }),
);

router.post(
  "/",
  validateBody(groupSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, group: await createGroup(uid(req), req.body) });
  }),
);

router.patch(
  "/:id",
  validateBody(groupSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, group: await updateGroup(uid(req), gid(req), req.body) });
  }),
);

router.delete(
  "/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await deleteGroup(uid(req), gid(req))) });
  }),
);

export default router;
