import { Router, type Router as ExpressRouter } from "express";
import { z } from "zod";
import { isAuth } from "../../middlewares/isAuth.js";
import { withWorkspace } from "../../middlewares/workspace.js";
import { validateBody } from "../../middlewares/validate.js";
import { loginLimiter } from "../../middlewares/rateLimiter.js";
import { asyncHandler } from "../../shared/utils/asyncHandler.js";
import { accountOverview, changePassword } from "./account.service.js";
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
  loginLimiter,
  validateBody(passwordSchema),
  asyncHandler(async (req, res) => {
    const result = await changePassword(req.user!.id, req.body.currentPassword, req.body.newPassword, req.sessionDeviceId);
    res.json({ success: true, message: "Password changed.", ...result });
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
  loginLimiter,
  validateBody(codeSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await confirmTwoFactorSetup(req.user!.id, req.body.code)) });
  }),
);
router.post(
  "/2fa/disable",
  loginLimiter,
  validateBody(disableSchema),
  asyncHandler(async (req, res) => {
    await disableTwoFactor(req.user!.id, req.body.password, req.body.code, { staff: req.user!.role !== "USER" });
    res.json({ success: true });
  }),
);
router.post(
  "/2fa/backup-codes",
  loginLimiter,
  validateBody(codeSchema),
  asyncHandler(async (req, res) => {
    res.json({ success: true, ...(await regenerateBackupCodes(req.user!.id, req.body.code)) });
  }),
);

export default router;
