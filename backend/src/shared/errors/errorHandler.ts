import { Request, Response, NextFunction } from "express";
import { Prisma } from "@prisma/client";
import { ZodError } from "zod";
import AppError from "./AppError.js";

/** The database can't be reached right now (down, restarting, too busy): the request may work in a moment */
export const isDatabaseDown = (err: unknown) =>
  err instanceof Prisma.PrismaClientInitializationError ||
  err instanceof Prisma.PrismaClientRustPanicError ||
  (err instanceof Prisma.PrismaClientKnownRequestError && ["P1001", "P1002", "P1008", "P1017", "P2024"].includes(err.code));

const UNAVAILABLE = "DiceLogin is having a short outage. Try again in a minute.";

export const errorHandler = (
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
) => {
  // a download (CSV) that broke half-way: the start is already sent, so just cut it off
  if (res.headersSent) {
    console.error("Error after the response started:", err);
    res.destroy();
    return;
  }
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

  // update/delete of a row that isn't there (deleted meanwhile, or an old link): not found, not a server fault
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2025") {
    return res.status(404).json({
      success: false,
      message: "Not found — it may have been deleted already.",
      error: { code: "NOT_FOUND", message: "Not found — it may have been deleted already." },
    });
  }

  // not the request's fault, and not a reason to sign anyone out: try again later
  if (isDatabaseDown(err)) {
    console.error("Database unreachable:", (err as Error).message);
    return res.status(503).set("Retry-After", "30").json({
      success: false,
      message: UNAVAILABLE,
      error: { code: "SERVICE_UNAVAILABLE", message: UNAVAILABLE },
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
