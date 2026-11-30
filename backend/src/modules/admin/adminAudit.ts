import { Prisma } from "@prisma/client";
import { Request } from "express";
import prisma from "../../database/prisma.js";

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

export const listAdminLog = async (opts: { cursor?: string; actorId?: string; action?: string; targetId?: string }) => {
  const where: Prisma.AdminAuditLogWhereInput = {};
  if (opts.actorId) where.actorId = opts.actorId;
  if (opts.action) where.action = { startsWith: opts.action };
  if (opts.targetId) where.targetId = opts.targetId;
  const rows = await prisma.adminAuditLog.findMany({
    where,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    take: 51,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
  });
  const hasMore = rows.length > 50;
  const items = hasMore ? rows.slice(0, 50) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
};
