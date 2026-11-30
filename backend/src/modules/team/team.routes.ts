import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import {
  acceptInvitation,
  declineInvitation,
  getContext,
  inviteMember,
  leaveTeam,
  listMembers,
  removeMember,
  updateMember,
} from "./team.service.js";

// Team — /api/team

const ROLES = ["ADMIN", "MANAGER", "MEMBER"] as const;

const inviteSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  role: z.enum(ROLES),
  groupIds: z.array(z.string()).max(500).default([]),
});
const updateSchema = z.object({
  role: z.enum(ROLES),
  groupIds: z.array(z.string()).max(500).default([]),
});

const me = (req: Request) => ({ id: req.user!.id, email: req.user!.email });
const pid = (req: Request) => String(req.params.id);

const router: ExpressRouter = Router();
router.use(isAuth);

// App শুরুতে: কোন team-এ, কোন role, কোন কোন team-এ আছি, কোন invitation বাকি
router.get(
  "/context",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await getContext(me(req), req.get("x-dicelogin-workspace") || undefined)) });
  }),
);

// নিজের invitation ও team
router.post(
  "/invitations/:id/accept",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await acceptInvitation(me(req), pid(req))) });
  }),
);
router.post(
  "/invitations/:id/decline",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await declineInvitation(me(req), pid(req))) });
  }),
);
router.post(
  "/leave/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await leaveTeam(me(req), pid(req))) });
  }),
);

// এখনকার team-এর members — Owner / Admin
const manage = [withWorkspace, requireRole(...CAN_MANAGE)];

router.get(
  "/members",
  ...manage,
  asyncHandler(async (req, res) => {
    res.json({ success: true, members: await listMembers(req.ws!) });
  }),
);
router.post(
  "/members",
  ...manage,
  validateBody(inviteSchema),
  asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, ...(await inviteMember(req.ws!, req.body)) });
  }),
);
router.patch(
  "/members/:id",
  ...manage,
  validateBody(updateSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, member: await updateMember(req.ws!, pid(req), req.body) });
  }),
);
router.delete(
  "/members/:id",
  ...manage,
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await removeMember(req.ws!, pid(req))) });
  }),
);

export default router;
