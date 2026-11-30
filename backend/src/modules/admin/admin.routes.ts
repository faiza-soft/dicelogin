import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { adminAudit, listAdminLog } from "./adminAudit.js";
import {
  adminStats,
  assertCanActOn,
  getUser,
  listStaff,
  listUsers,
  listWorkspaces,
  markVerified,
  resetTwoFactor,
  setStaffRole,
  signOutEverywhere,
  suspendUser,
  unsuspendUser,
} from "./admin.service.js";

// Admin area — /api/admin (DiceLogin staff only, two-step sign-in required).
// Non-staff get 404, so the area isn't advertised.

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const pid = (req: Request) => String(req.params.id);

const suspendSchema = z.object({ reason: z.string().trim().min(3, "Write a short reason").max(500) });
const staffSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE"]),
});
const roleSchema = z.object({ role: z.enum(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE", "USER"]) });

const router: ExpressRouter = Router();
router.use(isAuth, requireStaff);

router.get(
  "/me",
  asyncHandler(async (req, res) => {
    res.json({ success: true, role: req.user!.role });
  }),
);

router.get(
  "/stats",
  asyncHandler(async (_req, res) => {
    res.json({ success: true, ...(await adminStats()) });
  }),
);

// ─── Users ───
router.get(
  "/users",
  asyncHandler(async (req, res) => {
    res.json({
      success: true,
      ...(await listUsers({
        q: str(req.query.q, 254),
        status: str(req.query.status, 20),
        role: str(req.query.role, 20),
        cursor: str(req.query.cursor, 40),
      })),
    });
  }),
);

router.get(
  "/users/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, user: await getUser(pid(req)) });
  }),
);

router.post(
  "/users/:id/suspend",
  allow("SUPER_ADMIN", "ADMIN"),
  validateBody(suspendSchema),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    const result = await suspendUser(target.id, req.body.reason);
    await adminAudit(req, "user.suspend", { type: "user", id: target.id, label: target.email }, { reason: req.body.reason });
    res.json({ success: true, ...result });
  }),
);

router.post(
  "/users/:id/unsuspend",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    await unsuspendUser(target.id);
    await adminAudit(req, "user.unsuspend", { type: "user", id: target.id, label: target.email });
    res.json({ success: true });
  }),
);

router.post(
  "/users/:id/sign-out",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    const result = await signOutEverywhere(target.id);
    await adminAudit(req, "user.sign-out", { type: "user", id: target.id, label: target.email }, result);
    res.json({ success: true, ...result });
  }),
);

router.post(
  "/users/:id/reset-2fa",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    const result = await resetTwoFactor(target.id);
    await adminAudit(req, "user.reset-2fa", { type: "user", id: target.id, label: target.email });
    res.json({ success: true, ...result });
  }),
);

router.post(
  "/users/:id/verify",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    await markVerified(target.id);
    await adminAudit(req, "user.verify", { type: "user", id: target.id, label: target.email });
    res.json({ success: true });
  }),
);

// ─── Workspaces ───
router.get(
  "/workspaces",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await listWorkspaces({ q: str(req.query.q, 254), cursor: str(req.query.cursor, 40) })) });
  }),
);

// ─── Staff (super admin) ───
router.get(
  "/staff",
  allow("SUPER_ADMIN"),
  asyncHandler(async (_req, res) => {
    const staff = await listStaff();
    res.json({
      success: true,
      staff: staff.map(({ twoFactorEnabledAt, ...s }) => ({ ...s, twoFactor: !!twoFactorEnabledAt })),
    });
  }),
);

router.post(
  "/staff",
  allow("SUPER_ADMIN"),
  validateBody(staffSchema),
  asyncHandler(async (req, res) => {
    const result = await setStaffRole(req.user!.id, { email: req.body.email }, req.body.role);
    await adminAudit(req, "staff.add", { type: "staff", id: result.id, label: result.email }, { from: result.from, to: result.to });
    res.status(201).json({ success: true, ...result });
  }),
);

router.patch(
  "/staff/:id",
  allow("SUPER_ADMIN"),
  validateBody(roleSchema),
  asyncHandler(async (req, res) => {
    const result = await setStaffRole(req.user!.id, { id: pid(req) }, req.body.role);
    await adminAudit(req, result.staff ? "staff.role" : "staff.remove", { type: "staff", id: result.id, label: result.email }, {
      from: result.from,
      to: result.to,
    });
    res.json({ success: true, ...result });
  }),
);

// ─── Admin log ───
router.get(
  "/log",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    // Admins see only their own actions; super admins see everyone's
    const actorId = req.user!.role === "SUPER_ADMIN" ? str(req.query.actor, 40) : req.user!.id;
    res.json({
      success: true,
      ...(await listAdminLog({
        cursor: str(req.query.cursor, 40),
        actorId,
        action: str(req.query.action, 40),
        targetId: str(req.query.target, 40),
      })),
    });
  }),
);

export default router;
