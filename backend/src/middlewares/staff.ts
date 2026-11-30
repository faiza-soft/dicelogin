import { Request, Response, NextFunction } from "express";
import AppError from "../shared/errors/AppError.js";

// DiceLogin staff (admin area). After isAuth. Staff must have two-step sign-in on.

export type StaffRole = "SUPER_ADMIN" | "ADMIN" | "SUPPORT" | "FINANCE";
export const STAFF_ROLES: StaffRole[] = ["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE"];
export const isStaffRole = (role: string | undefined): role is StaffRole => STAFF_ROLES.includes(role as StaffRole);

/** Any staff role, with 2FA on */
export const requireStaff = (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user || !isStaffRole(req.user.role)) return next(new AppError("Not found", 404, "NOT_FOUND"));
  if (!req.user.twoFactor) {
    return next(
      new AppError("Turn on two-step sign-in in your account before using the admin area.", 403, "STAFF_2FA_REQUIRED"),
    );
  }
  next();
};

/** Only these staff roles */
export const allow =
  (...roles: StaffRole[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (req.user && roles.includes(req.user.role as StaffRole)) return next();
    next(new AppError("Your staff role can't do this.", 403, "STAFF_FORBIDDEN"));
  };
