// export const isAdmin = (req: any, res: any, next: any) => {
//   if (req.user.role !== "SUPER_ADMIN") {
//     return res.status(403).json({ message: "Forbidden" });
//   }
//   next();
// };

import { Request, Response, NextFunction } from "express";
import AppError from "../shared/errors/AppError.js";

export const isAdmin = (
  req: any,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    return next(
      new AppError("Unauthorized access", 401)
    );
  }

  if (req.user.role !== "SUPER_ADMIN") {
    return next(
      new AppError("Access denied. Admin only.", 403)
    );
  }

  next();
};