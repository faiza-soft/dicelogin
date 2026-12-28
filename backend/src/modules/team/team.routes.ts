import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import rateLimit from "express-rate-limit";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import {
  acceptInvitation,
  declineInvitation,
  getContext,
  getTeamSettings,
  inviteMember,
  leaveTeam,
  listMembers,
  removeMember,
  updateMember,
  updateTeamSettings,
} from "./team.service.js";
import { audit } from "../audit/audit.service.js";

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
  /** how many profiles this member may make; null: no limit of their own */
  profileLimit: z.number().int().min(0).max(100000).nullable().optional(),
  /** may move profiles to the trash / export profiles and cookies (left out: kept) */
  canDelete: z.boolean().optional(),
  canExport: z.boolean().optional(),
});
const settingsSchema = z.object({
  allowedIps: z.array(z.string().max(60)).max(500),
});

// Each invite emails someone, and removing then inviting again sends another — so invites are limited.
// Only sent ones count (a refused or duplicate invite emails nobody).
const tooMany = (message: string) => ({ success: false, message, error: { code: "RATE_LIMITED" } });
const inviteLimiter = [
  /** 30 invites per team per hour */
  rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 30,
    skipFailedRequests: true,
    keyGenerator: (req) => `invite|${req.ws!.ownerId}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: tooMany("Too many invites from this team. Try again in an hour."),
  }),
  /** the same address 3 times a day from one team */
  rateLimit({
    windowMs: 24 * 60 * 60 * 1000,
    limit: 3,
    skipFailedRequests: true,
    keyGenerator: (req) => `invite|${req.ws!.ownerId}|${String(req.body?.email ?? "").trim().toLowerCase()}`,
    standardHeaders: true,
    legacyHeaders: false,
    message: tooMany("This address was invited too many times today. Try again tomorrow."),
  }),
];

const me = (req: Request) => ({ id: req.user!.id, email: req.user!.email });
const pid = (req: Request) => String(req.params.id);

const router: ExpressRouter = Router();
router.use(isAuth);

// App শুরুতে: কোন team-এ, কোন role, কোন কোন team-এ আছি, কোন invitation বাকি
router.get(
  "/context",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await getContext(me(req), req.get("x-dicelogin-workspace") || undefined, req.ip)) });
  }),
);

// নিজের invitation ও team
router.post(
  "/invitations/:id/accept",
  asyncHandler(async (req, res) => {
    const result = await acceptInvitation(me(req), pid(req));
    audit(req, "team.join", { type: "team", name: req.user!.email }, undefined, result.ownerId);
    res.json({ success: true, ...result });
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
    const result = await leaveTeam(me(req), pid(req));
    audit(req, "team.leave", { type: "team", name: req.user!.email }, undefined, pid(req));
    res.json({ success: true, ...result });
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
  ...inviteLimiter,
  asyncHandler(async (req, res) => {
    const result = await inviteMember(req.ws!, req.body);
    audit(req, "member.invite", { type: "member", id: result.member.id, name: result.member.email }, { role: req.body.role });
    res.status(201).json({ success: true, ...result });
  }),
);
router.patch(
  "/members/:id",
  ...manage,
  validateBody(updateSchema),
  asyncHandler(async (req, res) => {
    const member = await updateMember(req.ws!, pid(req), req.body);
    audit(req, "member.update", { type: "member", id: member.id, name: member.email }, {
      role: member.role,
      groups: member.groups.map((g) => g.name).slice(0, 20),
      profileLimit: member.profileLimit,
      canDelete: member.canDelete,
      canExport: member.canExport,
    });
    res.json({ success: true, member });
  }),
);
router.delete(
  "/members/:id",
  ...manage,
  asyncHandler(async (req, res) => {
    const result = await removeMember(req.ws!, pid(req));
    audit(req, "member.remove", { type: "member", id: pid(req), name: result.email });
    res.json({ success: true, removed: result.removed });
  }),
);

// Where members may use the team from — the owner sets it, admins can see it
router.get(
  "/settings",
  ...manage,
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await getTeamSettings(req.ws!)), yourIp: req.ip ?? null });
  }),
);
router.put(
  "/settings",
  ...manage,
  validateBody(settingsSchema),
  asyncHandler(async (req, res) => {
    const result = await updateTeamSettings(req.ws!, req.body);
    audit(req, "team.settings", { type: "team", name: req.user!.email }, { allowedIps: result.allowedIps.slice(0, 20) });
    res.json({ success: true, ...result, yourIp: req.ip ?? null });
  }),
);

export default router;
