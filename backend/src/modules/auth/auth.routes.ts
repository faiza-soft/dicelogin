import { Router, type Router as ExpressRouter } from "express";
import {
  sendOtp,
  verifySignup,
  login,
  refresh,
  logout,
  me,
  forgotPassword,
  resetPassword,
} from "./auth.controller.js";
import { loginLimiter } from "../../middlewares/rateLimiter.js";

const router:ExpressRouter = Router();

router.post("/send-otp", loginLimiter, sendOtp);
router.post("/verify-signup", loginLimiter, verifySignup);
router.post("/login", loginLimiter, login);
router.post("/password/forgot", loginLimiter, forgotPassword);
router.post("/password/reset", loginLimiter, resetPassword);
router.post("/refresh", refresh);
router.post("/logout", logout);
router.get("/me", me);

export default router;