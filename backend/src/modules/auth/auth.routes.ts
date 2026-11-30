import { Router, type Router as ExpressRouter } from "express";
import {
  sendOtp,
  verifySignup,
  login,
  loginTwoFactor,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
  listDevices,
  signOutDevice,
  signOutOtherDevices,
} from "./auth.controller.js";
import { isAuth } from "../../middlewares/isAuth.js";
import { loginLimiter } from "../../middlewares/rateLimiter.js";

const router:ExpressRouter = Router();

router.post("/send-otp", loginLimiter, sendOtp);
router.post("/verify-signup", loginLimiter, verifySignup);
router.post("/login", loginLimiter, login);
router.post("/login/2fa", loginLimiter, loginTwoFactor);
router.post("/password/forgot", loginLimiter, forgotPassword);
router.post("/password/reset", loginLimiter, resetPassword);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", me);

// Signed-in devices (Settings)
router.get("/devices", isAuth, listDevices);
router.post("/devices/sign-out-others", isAuth, signOutOtherDevices);
router.post("/devices/:id/sign-out", isAuth, signOutDevice);

export default router;