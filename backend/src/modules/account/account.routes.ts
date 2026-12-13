import { pagingFrom } from "../../shared/utils/paging.js";
import { Router, type Router as ExpressRouter } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { accountOverview, changePassword } from "./account.service.js";
import { deleteOwnAccount, deletionSummary } from "./deleteAccount.service.js";
import { clearCookies } from "../../shared/utils/cookies.js";
import { alertSettings, loginHistory, securityAlert, setAlertSettings } from "./security.service.js";
import { clientInfo } from "../../shared/utils/clientInfo.js";
import prisma from "../../database/prisma.js";
import { staffTwoFactorRequired } from "../../middlewares/staff.js";
import {
  confirmTwoFactorSetup,
  disableTwoFactor,
  regenerateBackupCodes,
  startTwoFactorSetup,
  twoFactorStatus,
} from "./twoFactor.service.js";

// Account — /api/account (the signed-in person, any role)

const passwordSchema = z.object({
  currentPassword: z.string().min(1, "Enter your current password").max(200),
  newPassword: z.string().min(6, "Use at least 6 characters").max(200),
});
const codeSchema = z.object({ code: z.string().trim().min(6, "Enter the 6-digit code").max(20) });
const deleteSchema = z.object({
  password: z.string().min(1, "Enter your password").max(200),
  code: z.string().trim().max(20).optional(),
  confirm: z.string().trim().min(1, "Type your email").max(254),
});
const disableSchema = z.object({ password: z.string().min(1).max(200), code: z.string().trim().min(6).max(20) });

const router: ExpressRouter = Router();
router.use(isAuth);

router.get(
  "/overview",
  withWorkspace,
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await accountOverview(req.user!.id, req.ws!)) });
  }),
);

router.post(
  "/password",
  validateBody(passwordSchema),
  asyncHandler(async (req, res) => {
    const result = await changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword, req.sessionDeviceId);
    const from = clientInfo(req);
    securityAlert(req.user!.id, "password_changed", { Device: from.name, "IP address": from.ip });
    res.json({ success: true, message: "Password changed.", ...result });
  }),
);

// Delete the account (with everything in its workspace)
router.get(
  "/delete",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await deletionSummary(req.user!.id)) });
  }),
);
router.post(
  "/delete",
  validateBody(deleteSchema),
  asyncHandler(async (req, res) => {
    await deleteOwnAccount(req.user!.id, req.body);
    clearCookies(res);
    res.json({ success: true, message: "Your account was deleted." });
  }),
);

// Two-step sign-in
router.get(
  "/2fa",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await twoFactorStatus(req.user!.id)) });
  }),
);
router.post(
  "/2fa/setup",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await startTwoFactorSetup(req.user!.id)) });
  }),
);
router.post(
  "/2fa/enable",
  validateBody(codeSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await confirmTwoFactorSetup(req.user!.id, req.body.code)) });
  }),
);
router.post(
  "/2fa/disable",
  validateBody(disableSchema),
  asyncHandler(async (req, res) => {
    await disableTwoFactor(req.user!.id, req.body.password, req.body.code, { staff: req.user!.role !== "USER" && (await staffTwoFactorRequired()) });
    const from = clientInfo(req);
    securityAlert(req.user!.id, "2fa_off", { Device: from.name, "IP address": from.ip });
    res.json({ success: true });
  }),
);
router.post(
  "/2fa/backup-codes",
  validateBody(codeSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await regenerateBackupCodes(req.user!.id, req.body.code)) });
  }),
);

// Sign-in history and security emails
router.get(
  "/login-history",
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await loginHistory(req.user!.id, pagingFrom(req.query))) });
  }),
);
router.get(
  "/security-alerts",
  asyncHandler(async (req, res) => {
    res.json({ success: true, enabled: await alertSettings(req.user!.id) });
  }),
);
router.put(
  "/security-alerts",
  validateBody(z.object({ enabled: z.boolean() })),
  asyncHandler(async (req, res) => {
    res.json({ success: true, enabled: (await setAlertSettings(req.user!.id, req.body.enabled)).securityAlerts });
  }),
);

// news and offers by email (Admin → Emails); account, security and billing emails always go
router.get(
  "/news-emails",
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id }, select: { marketingOptOut: true } });
    res.json({ success: true, enabled: !user?.marketingOptOut });
  }),
);
router.put(
  "/news-emails",
  validateBody(z.object({ enabled: z.boolean() })),
  asyncHandler(async (req, res) => {
    await prisma.user.update({ where: { id: req.user!.id }, data: { marketingOptOut: !req.body.enabled } });
    res.json({ success: true, enabled: req.body.enabled });
  }),
);

export default router;
