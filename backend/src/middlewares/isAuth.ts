import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../database/prisma.js";
import AppError from "../shared/errors/AppError.js";
import { readAccessToken } from "../shared/utils/authTransport.js";
import { isBlocked } from "../shared/utils/suspension.js";

interface JwtPayloadWithId extends jwt.JwtPayload {
  id: string;
  deviceId?: string;
}

export const isAuth = async (
  req: any,
  res: Response,
  next: NextFunction
) => {
  // /api/v1: already signed in with an API key (apiKeyAuth)
  if (req.apiKey && req.user) return next();
  try {
    const token = readAccessToken(req); // Bearer header বা cookie

    if (!token) {
      return next(
        new AppError("Unauthorized. No token found.", 401)
      );
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET!
    ) as JwtPayloadWithId;

    const user = await prisma.user.findUnique({
      where: { id: decoded.id },
      select: {
        id: true,
      
        email: true,
        role: true,
        isVerified: true,
        suspendedAt: true,
        suspendedUntil: true,
        twoFactorEnabledAt: true,
      },
    });

    if (!user) {
      // the account was deleted: sign out like any other ended session
      return next(new AppError("This account no longer exists.", 401, "ACCOUNT_DELETED"));
    }

    if (await isBlocked(user)) {
      return next(new AppError("This account is blocked. Contact support@dicelogin.com.", 403, "ACCOUNT_SUSPENDED"));
    }

    // অন্য device থেকে sign out করানো হলে সাথে সাথে বন্ধ
    if (decoded.deviceId) {
      const device = await prisma.device.findFirst({
        where: { id: decoded.deviceId, userId: user.id },
        select: { revokedAt: true },
      });
      if (!device || device.revokedAt) {
        return next(new AppError("You were signed out on this device.", 401, "DEVICE_SIGNED_OUT"));
      }
    }

    req.user = { id: user.id, email: user.email, role: user.role, twoFactor: !!user.twoFactorEnabledAt };
    req.sessionDeviceId = decoded.deviceId;

    next();
  } catch (error) {
    // only a bad or expired token means "sign in again"; the database being down is a short outage (503)
    if (error instanceof jwt.JsonWebTokenError) return next(new AppError("Invalid or expired token", 401));
    return next(error);
  }
};