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

const router:ExpressRouter = Router();

router.post("/send-otp", sendOtp);
router.post("/verify-signup", verifySignup);
router.post("/login", login);
router.post("/login/2fa", loginTwoFactor);
router.post("/password/forgot", forgotPassword);
router.post("/password/reset", resetPassword);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", me);

// Signed-in devices (Settings)
router.get("/devices", isAuth, listDevices);
router.post("/devices/sign-out-others", isAuth, signOutOtherDevices);
router.post("/devices/:id/sign-out", isAuth, signOutDevice);

export default router;