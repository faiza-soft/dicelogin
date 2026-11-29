import asyncHandler from "express-async-handler";
import { Request, Response, RequestHandler } from "express";
import {
  sendOtpService,
  verifySignupService,
  loginService,
  refreshService,
  logoutService,
  meService,
  forgotPasswordService,
  resetPasswordService,
} from "./auth.service.js";
import { clearCookies, setCookies } from "../../shared/utils/cookies.js";
import AppError from "../../shared/errors/AppError.js";

export const sendOtp: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    await sendOtpService(req.body.email);
    res.json({ message: "OTP sent" });
  },
);

export const verifySignup: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const { accessToken, refreshToken } = await verifySignupService(
      req.body.email,
      req.body.otp,
      req.body.password,
    );

    setCookies(res, accessToken, refreshToken);

    res.json({ message: "Signup success" });
  },
);

export const login: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const tokens = await loginService(req.body.email, req.body.password);

    setCookies(res, tokens.accessToken, tokens.refreshToken);

    res.json({ message: "Login success" });
  },
);

export const refresh: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const oldToken = req.cookies.refreshToken;

    if (!oldToken) {
      throw new AppError("No token", 401);
    }

    const { access, refresh } = await refreshService(oldToken);

    setCookies(res, access, refresh);

    res.json({ ok: true });
  },
);

export const me:RequestHandler = asyncHandler(async (req, res) => {
  const token = req.cookies.accessToken;

  if (!token) {
    throw new AppError("Unauthorized", 401);
  }

  const user = await meService(token);

  res.json({ user });
});

export const logout: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const token = req.cookies.refreshToken;

    await logoutService(token);

    clearCookies(res);

    res.json({ message: "Logout success" });
  },
);


export const forgotPassword: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
  await forgotPasswordService(req.body?.email);
  // account থাকুক বা না থাকুক একই উত্তর
  res.json({ message: "If an account exists for this email, a reset code has been sent." });
});

export const resetPassword: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
  await resetPasswordService(req.body?.email, req.body?.otp, req.body?.password);
  clearCookies(res);
  res.json({ message: "Password changed. Please log in with your new password." });
});
