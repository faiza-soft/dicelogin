import { Request, Response, NextFunction } from "express";
import AppError from "../shared/errors/AppError.js";
import { getSetting } from "../modules/system/settings.js";

// DiceLogin staff (admin area). After isAuth. Two-step sign-in is required only when a super admin
// turned that on (Admin → Settings → Security).

export type StaffRole = "SUPER_ADMIN" | "ADMIN" | "SUPPORT" | "FINANCE";
export const STAFF_ROLES: StaffRole[] = ["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE"];
export const isStaffRole = (role: string | undefined): role is StaffRole => STAFF_ROLES.includes(role as StaffRole);

/** Must staff use two-step sign-in? (Admin → Settings) */
export const staffTwoFactorRequired = async () => (await getSetting("security")).staffTwoFactor === true;

/** Any staff role (with 2FA on, when that's required) */
export const requireStaff = async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !isStaffRole(req.user.role)) return next(new AppError("Not found", 404, "NOT_FOUND"));
  try {
    if (!req.user.twoFactor && (await staffTwoFactorRequired())) {
      return next(new AppError("Turn on two-step sign-in in your account before using the admin area.", 403, "STAFF_2FA_REQUIRED"));
    }
    next();
  } catch (err) {
    next(err);
  }
};

/** Only these staff roles */
export const allow =
  (...roles: StaffRole[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (req.user && roles.includes(req.user.role as StaffRole)) return next();
    next(new AppError("Your staff role can't do this.", 403, "STAFF_FORBIDDEN"));
  };
