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
  listDevicesService,
  signOutDeviceService,
  signOutOtherDevicesService,
  type ClientInfo,
} from "./auth.service.js";
import { clearCookies } from "../../shared/utils/cookies.js";
import { isDesktopClient, readAccessToken, readRefreshToken, sendTokens } from "../../shared/utils/authTransport.js";
import AppError from "../../shared/errors/AppError.js";

/** "Chrome on Windows" — browser login-এ নাম */
const browserName = (ua: string) => {
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\//.test(ua)
      ? "Opera"
      : /Firefox\//.test(ua)
        ? "Firefox"
        : /Chrome\//.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Browser";
  const os = /Windows/.test(ua)
    ? "Windows"
    : /Android/.test(ua)
      ? "Android"
      : /iPhone|iPad/.test(ua)
        ? "iOS"
        : /Mac OS X/.test(ua)
          ? "macOS"
          : /Linux/.test(ua)
            ? "Linux"
            : "";
  return os ? `${browser} on ${os}` : browser;
};

/** Login কোন device থেকে — desktop app নিজের PC-র নাম পাঠায় */
const clientInfo = (req: Request): ClientInfo => {
  const desktop = isDesktopClient(req);
  const sent = typeof req.body?.deviceName === "string" ? req.body.deviceName.trim().slice(0, 80) : "";
  return {
    client: desktop ? "desktop" : "web",
    name: sent || (desktop ? "DiceLogin app" : browserName(req.get("user-agent") ?? "")),
    ip: req.ip ?? null,
  };
};

export const sendOtp: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    await sendOtpService(req.body.email);
    res.json({ message: "OTP sent" });
  },
);

export const verifySignup: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const tokens = await verifySignupService(req.body.email, req.body.otp, req.body.password, clientInfo(req));
    sendTokens(req, res, tokens, { message: "Signup success" });
  },
);

export const login: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const tokens = await loginService(req.body.email, req.body.password, clientInfo(req));
    sendTokens(req, res, tokens, { message: "Login success" });
  },
);

export const refresh: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    const oldToken = readRefreshToken(req);

    if (!oldToken) {
      throw new AppError("No token", 401, "NO_REFRESH_TOKEN");
    }

    const { access, refresh } = await refreshService(oldToken, req.ip ?? null);
    sendTokens(req, res, { accessToken: access, refreshToken: refresh }, { ok: true });
  },
);

export const me:RequestHandler = asyncHandler(async (req, res) => {
  const token = readAccessToken(req);

  if (!token) {
    throw new AppError("Unauthorized", 401, "UNAUTHORIZED");
  }

  const user = await meService(token);

  res.json({ user });
});

export const logout: RequestHandler = asyncHandler(
  async (req: Request, res: Response) => {
    await logoutService(readRefreshToken(req));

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

// ─── Signed-in devices ───────────────────────────────────────

export const listDevices: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, devices: await listDevicesService(req.user!.id, req.sessionDeviceId) });
});

export const signOutDevice: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, ...(await signOutDeviceService(req.user!.id, String(req.params.id))) });
});

export const signOutOtherDevices: RequestHandler = asyncHandler(async (req: Request, res: Response) => {
  res.json({ success: true, ...(await signOutOtherDevicesService(req.user!.id, req.sessionDeviceId)) });
});
