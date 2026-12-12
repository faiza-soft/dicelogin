import { Prisma } from "@prisma/client";
import { Request } from "express";
import prisma from "../../database/prisma.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";

// Admin log — every staff action, written right after it. Awaited and tried 3 times. If the log still
// can't be written, the action has already happened: the staff member is not told it failed (they would
// do it again), and the missing entry goes to the server log instead.

export const adminAudit = async (
  req: Request,
  action: string,
  target: { type: "user" | "staff" | "workspace" | "system"; id?: string | null; label?: string },
  details?: Record<string, unknown>,
) => {
  const actor = req.user!;
  const data = {
    actorId: actor.id,
    actorEmail: actor.email,
    action,
    targetType: target.type,
    targetId: target.id ?? null,
    targetLabel: (target.label ?? "").slice(0, 200),
    details: details ? (details as Prisma.InputJsonValue) : undefined,
    ip: (req.ip ?? "").slice(0, 64) || null,
  };
  for (let attempt = 1; ; attempt++) {
    try {
      await prisma.adminAuditLog.create({ data });
      return;
    } catch (err) {
      if (attempt >= 3) {
        console.error("Admin log entry could not be saved:", JSON.stringify({ ...data, details: data.details ?? null }), err);
        return;
      }
      await new Promise((r) => setTimeout(r, 200 * attempt));
    }
  }
};

export const listAdminLog = async (opts: { paging: Paging; actorId?: string; action?: string; targetId?: string }) => {
  const where: Prisma.AdminAuditLogWhereInput = {};
  if (opts.actorId) where.actorId = opts.actorId;
  if (opts.action) where.action = { startsWith: opts.action };
  if (opts.targetId) where.targetId = opts.targetId;
  const [items, total] = await Promise.all([
    prisma.adminAuditLog.findMany({ where, orderBy: [{ createdAt: "desc" }, { id: "desc" }], ...pageArgs(opts.paging) }),
    prisma.adminAuditLog.count({ where }),
  ]);
  return paged(items, total, opts.paging);
};
