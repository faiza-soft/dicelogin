import { Prisma } from "@prisma/client";
import { Request } from "express";
import prisma from "../../database/prisma.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";

// Admin log — every staff action. Awaited (unlike the team audit log): if we can't record it,
// the action is reported as failed rather than happening silently.

export const adminAudit = async (
  req: Request,
  action: string,
  target: { type: "user" | "staff" | "workspace" | "system"; id?: string | null; label?: string },
  details?: Record<string, unknown>,
) => {
  const actor = req.user!;
  await prisma.adminAuditLog.create({
    data: {
      actorId: actor.id,
      actorEmail: actor.email,
      action,
      targetType: target.type,
      targetId: target.id ?? null,
      targetLabel: (target.label ?? "").slice(0, 200),
      details: details ? (details as Prisma.InputJsonValue) : undefined,
      ip: (req.ip ?? "").slice(0, 64) || null,
    },
  });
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
