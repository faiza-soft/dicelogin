import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import prisma from "../database/prisma.js";
import AppError from "../shared/errors/AppError.js";

interface JwtPayloadWithId extends jwt.JwtPayload {
  id: string;
}

export const isAuth = async (
  req: any,
  res: Response,
  next: NextFunction
) => {
  try {
    const token = req.cookies.accessToken;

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
      },
    });

    if (!user) {
      return next(
        new AppError("User not found", 404)
      );
    }

    req.user = user;

    next();
  } catch (error) {
    return next(
      new AppError("Invalid or expired token", 401)
    );
  }
};