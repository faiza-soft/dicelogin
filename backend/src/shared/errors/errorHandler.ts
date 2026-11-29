import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import AppError from "./AppError.js";

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      message: err.message,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({
      path: issue.path.join("."),
      message: issue.message,
    }));
    const firstMessage = details[0]?.message || "Invalid request input";
    return res.status(400).json({
      success: false,
      message: firstMessage,
      error: {
        code: "VALIDATION_ERROR",
        message: firstMessage,
        details,
      },
    });
  }

  console.error("Unhandled error:", err);

  return res.status(500).json({
    success: false,
    message: "Internal Server Error",
    error: {
      code: "INTERNAL_ERROR",
      message: "Internal Server Error",
    },
  });
};
