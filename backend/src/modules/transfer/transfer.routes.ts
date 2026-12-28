import { Router, type Router as ExpressRouter, Request, RequestHandler } from "express";
import rateLimit from "express-rate-limit";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { CAN_MANAGE, requirePermission, requireRole, withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { audit } from "../audit/audit.service.js";
import { acceptTransfer, cancelTransfer, declineTransfer, listTransfers, profilesInTransfer, profilesMovedAway, profilesWithoutCopy, sendTransfer } from "./transfer.service.js";

// Profile transfer — /api/transfers

const sendSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  profileIds: z.array(z.string().min(1).max(40)).min(1, "Choose profiles").max(100, "Up to 100 profiles at a time"),
  withData: z.boolean().default(true),
  password: z.string().min(1, "Enter your password").max(200),
  code: z.string().trim().max(20).optional(),
});

const me = (req: Request) => ({ id: req.user!.id, email: req.user!.email });
const tid = (req: Request) => String(req.params.id);
type Item = { id: string; name: string; number: number };
const names = (t: { profiles: unknown }) => (Array.isArray(t.profiles) ? (t.profiles as Item[]) : []).map((p) => p.name || "Untitled profile");
const label = (t: { profiles: unknown }) => {
  const n = names(t);
  return n.length === 1 ? n[0] : `${n.length} profiles`;
};

/** Moving profiles needs the person's own password — never an API key */
const noApiKey: RequestHandler = (req, _res, next) =>
  next(req.apiKey ? new AppError("Transfers can't be made with an API key.", 403, "FORBIDDEN") : undefined);

/** Wrong passwords: 10 per person per 15 minutes */
const sendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  keyGenerator: (req) => `transfer|${req.user?.id ?? ""}`,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many tries. Wait 15 minutes.", error: { code: "RATE_LIMITED" } },
});

const router: ExpressRouter = Router();
router.use(isAuth, noApiKey, withWorkspace);

// incoming (to me) and outgoing (from this workspace, Owner / Admin), the workspace's profiles waiting to move,
// and those moved away lately (each app deletes their browser data from its computer)
router.get(
  "/",
  asyncHandler(async (req, res) => {
    const [lists, inTransfer, movedAway] = await Promise.all([
      listTransfers(me(req), req.ws!),
      profilesInTransfer(req.ws!.ownerId),
      profilesMovedAway(req.ws!.ownerId),
    ]);
    res.json({ success: true, ...lists, inTransfer, movedAway });
  }),
);

router.post(
  "/",
  requireRole(...CAN_MANAGE),
  // sending profiles to another account takes them out of the team
  requirePermission("export"),
  sendLimiter,
  validateBody(sendSchema),
  asyncHandler(async (req, res) => {
    const result = await sendTransfer(req.ws!, me(req), req.body);
    const t = result.transfer;
    audit(req, "profile.transfer.send", { type: "profile", id: t.profileIds?.[0] ?? null, name: label(t) }, {
      to: t.toEmail,
      withData: t.withData,
      count: names(t).length,
      names: names(t).slice(0, 20),
    });
    res.status(201).json({ success: true, ...result });
  }),
);

// the send dialog warns before sending: these have no cloud backup, so only their settings would move
router.post(
  "/check",
  requireRole(...CAN_MANAGE),
  validateBody(z.object({ profileIds: z.array(z.string().min(1).max(40)).min(1).max(100) })),
  asyncHandler(async (req, res) => {
    res.json({ success: true, noCloudCopy: await profilesWithoutCopy(req.ws!.ownerId, req.body.profileIds) });
  }),
);

router.post(
  "/:id/cancel",
  requireRole(...CAN_MANAGE),
  asyncHandler(async (req, res) => {
    const t = await cancelTransfer(req.ws!, tid(req));
    audit(req, "profile.transfer.cancel", { type: "profile", name: label(t) }, { to: t.toEmail });
    res.json({ success: true, transfer: t });
  }),
);

// the recipient answers for their own account, whatever workspace the app shows
router.post(
  "/:id/accept",
  asyncHandler(async (req, res) => {
    const t = await acceptTransfer(me(req), tid(req));
    const details = { from: t.fromEmail, to: t.toEmail, withData: t.withData, count: names(t).length, names: names(t).slice(0, 20) };
    audit(req, "profile.transfer.accept", { type: "profile", name: label(t) }, details, req.user!.id);
    audit(req, "profile.transfer.accept", { type: "profile", name: label(t) }, details, t.fromUserId);
    res.json({ success: true, transfer: t });
  }),
);

router.post(
  "/:id/decline",
  asyncHandler(async (req, res) => {
    const t = await declineTransfer(me(req), tid(req));
    audit(req, "profile.transfer.decline", { type: "profile", name: label(t) }, { from: t.fromEmail }, t.fromUserId);
    res.json({ success: true, transfer: t });
  }),
);

export default router;
