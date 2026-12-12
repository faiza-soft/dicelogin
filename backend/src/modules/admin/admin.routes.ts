import { pagingFrom } from "../../shared/utils/paging.js";
import { deleteCustomer } from "../account/deleteAccount.service.js";
import { Router, type Router as ExpressRouter, Request } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { allow, requireStaff, staffTwoFactorRequired } from "../../middlewares/staff.js";
import { validateBody } from "../../middlewares/validate.js";
import AppError from "../../shared/errors/AppError.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { sendSecurityEmail } from "../../shared/utils/sendEmail.js";
import { forgotPasswordService } from "../auth/auth.service.js";
import { adminAudit, listAdminLog } from "./adminAudit.js";
import {
  adminStats,
  assertCanActOn,
  changeEmail,
  createCustomer,
  getUser,
  getUserRelated,
  getWorkspace,
  listStaff,
  listUsers,
  listWorkspaces,
  markVerified,
  removeWorkspaceMember,
  resetTwoFactor,
  setStaffRole,
  signOutEverywhere,
  signOutOneDevice,
  suspendUser,
  unsuspendUser,
  USER_SORTS,
} from "./admin.service.js";

// Admin area — /api/admin (DiceLogin staff only, two-step sign-in required).
// Non-staff get 404, so the area isn't advertised.

const str = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : undefined);
const pid = (req: Request) => String(req.params.id);

const suspendSchema = z.object({
  reason: z.string().trim().min(3, "Write a short reason").max(500),
  // empty = blocked until staff unblock it
  until: z.coerce
    .date()
    .nullable()
    .optional()
    .refine((d) => !d || (d.getTime() > Date.now() && d.getTime() < Date.now() + 366 * 86400_000), "Pick a time within the next year"),
});
const staffSchema = z.object({
  email: z.string().trim().email("Enter a valid email").max(254),
  role: z.enum(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE"]),
});
const emailField = z.string().trim().toLowerCase().email("Enter a valid email").max(254);
const createUserSchema = z.object({
  email: emailField,
  // empty = a temporary password is made and shown once
  password: z.string().min(8, "Use at least 8 characters").max(128).or(z.literal("")).default(""),
});
const roleSchema = z.object({ role: z.enum(["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE", "USER"]) });

const router: ExpressRouter = Router();
router.use(isAuth, requireStaff);

router.get(
  "/me",
  asyncHandler(async (req, res) => {
    res.json({ success: true, role: req.user!.role, twoFactorRequired: await staffTwoFactorRequired() });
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
        sort: USER_SORTS.find((s) => s === req.query.sort),
        paging: pagingFrom(req.query),
      })),
    });
  }),
);

router.get(
  "/users/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, user: await getUser(pid(req), req.user!.role) });
  }),
);

// profiles, tickets, billing and admin log of one account (what each part shows depends on the staff role)
router.get(
  "/users/:id/related",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await getUserRelated(pid(req), req.user!)) });
  }),
);

router.post(
  "/users/:id/devices/:deviceId/sign-out",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    const device = await signOutOneDevice(target.id, String(req.params.deviceId));
    await adminAudit(req, "user.sign-out-device", { type: "user", id: target.id, label: target.email }, { device: device.name });
    res.json({ success: true });
  }),
);

// the same reset code the customer gets from "Forgot password" — staff never see or set the password
router.post(
  "/users/:id/password-reset",
  allow("SUPER_ADMIN", "ADMIN", "SUPPORT"),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    const user = await getUser(target.id);
    if (!user.isVerified) throw new AppError("This account isn't verified yet — mark it verified first.", 400, "NOT_VERIFIED");
    if (user.suspendedAt) throw new AppError("This account is blocked — unblock it first.", 400, "SUSPENDED");
    try {
      await forgotPasswordService(target.email);
    } catch (err) {
      console.error("Password reset email failed:", err);
      throw new AppError("The email couldn't be sent — check the email settings (Admin → System).", 502, "EMAIL_FAILED");
    }
    await adminAudit(req, "user.password-reset", { type: "user", id: target.id, label: target.email });
    res.json({ success: true });
  }),
);

router.post(
  "/users/:id/suspend",
  allow("SUPER_ADMIN", "ADMIN"),
  validateBody(suspendSchema),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    const result = await suspendUser(target.id, req.body.reason, req.body.until);
    await adminAudit(req, "user.suspend", { type: "user", id: target.id, label: target.email }, { reason: req.body.reason, until: req.body.until ?? null });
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

router.post(
  "/users",
  allow("SUPER_ADMIN", "ADMIN"),
  validateBody(createUserSchema),
  asyncHandler(async (req, res) => {
    const result = await createCustomer(req.body.email, req.body.password || undefined);
    await adminAudit(req, "user.create", { type: "user", id: result.user.id, label: result.user.email }, {
      temporaryPassword: !!result.temporaryPassword,
    });
    res.status(201).json({ success: true, ...result });
  }),
);

router.put(
  "/users/:id/email",
  allow("SUPER_ADMIN", "ADMIN"),
  validateBody(z.object({ email: emailField })),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    if (target.email.toLowerCase() === req.body.email) {
      res.json({ success: true, signedOut: 0 });
      return;
    }
    const result = await changeEmail(target.id, req.body.email);
    await adminAudit(req, "user.email", { type: "user", id: target.id, label: req.body.email }, { from: target.email, to: req.body.email });
    void sendSecurityEmail(
      target.email,
      "Your DiceLogin sign-in email was changed",
      "Your sign-in email was changed",
      `DiceLogin support changed the email you sign in with to ${req.body.email}.`,
      [`Old: ${target.email}`, `New: ${req.body.email}`],
    ).catch(() => undefined);
    res.json({ success: true, ...result });
  }),
);

router.delete(
  "/users/:id",
  allow("SUPER_ADMIN"),
  validateBody(z.object({ confirm: z.string().trim().toLowerCase() })),
  asyncHandler(async (req, res) => {
    const target = await assertCanActOn(req.user!, pid(req));
    if (target.role !== "USER") throw new AppError("Remove the staff role first (Admin → Staff).", 400, "STAFF_ACCOUNT");
    if (req.body.confirm !== target.email.toLowerCase()) throw new AppError("Type the account's email to confirm.", 400, "CONFIRM_MISMATCH");
    await deleteCustomer(target.id);
    await adminAudit(req, "user.delete", { type: "user", id: target.id, label: target.email });
    res.json({ success: true });
  }),
);

// ─── Workspaces ───
router.get(
  "/workspaces",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await listWorkspaces({ q: str(req.query.q, 254), paging: pagingFrom(req.query) })) });
  }),
);

router.get(
  "/workspaces/:id",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await getWorkspace(pid(req))) });
  }),
);

router.delete(
  "/workspaces/:id/members/:memberId",
  allow("SUPER_ADMIN", "ADMIN"),
  asyncHandler(async (req, res) => {
    const owner = await getUser(pid(req));
    const member = await removeWorkspaceMember(owner.id, String(req.params.memberId));
    await adminAudit(req, member.status === "pending" ? "workspace.invite-cancel" : "workspace.member-remove", {
      type: "workspace",
      id: owner.id,
      label: owner.email,
    }, { member: member.email, role: member.role });
    res.json({ success: true });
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
        paging: pagingFrom(req.query),
        actorId,
        action: str(req.query.action, 40),
        targetId: str(req.query.target, 40),
      })),
    });
  }),
);

export default router;
