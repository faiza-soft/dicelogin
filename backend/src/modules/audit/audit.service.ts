import { pageArgs, paged, pagingFrom, type Paging } from "../../shared/utils/paging.js";
import { Prisma } from "@prisma/client";
import { Request } from "express";
import prisma from "../../database/prisma.js";

// Audit log — workspace-এ কে কখন কী করেছে।
// লেখা ব্যর্থ হলেও আসল কাজ থামে না (শুধু console-এ)। Password / cookie / secret কখনো details-এ নয়।

export type AuditTarget = { type: "profile" | "group" | "proxy" | "member" | "team" | "extension" | "apikey" | "webhook" | "status"; id?: string | null; name?: string };

const clip = (v: string, n = 200) => (v.length > n ? `${v.slice(0, n)}…` : v);

/** কাজ সফল হওয়ার পরে ডাকা — await করার দরকার নেই। ownerId না দিলে এখনকার workspace */
export const audit = (
  req: Request,
  action: string,
  target: AuditTarget,
  details?: Record<string, unknown>,
  ownerId?: string,
) => {
  const workspaceId = ownerId ?? req.ws?.ownerId;
  const user = req.user;
  if (!workspaceId || !user) return;
  void prisma.auditLog
    .create({
      data: {
        ownerId: workspaceId,
        actorId: user.id,
        actorEmail: user.email,
        action,
        targetType: target.type,
        targetId: target.id ?? null,
        targetName: clip(target.name ?? ""),
        details: details ? (details as Prisma.InputJsonValue) : undefined,
        ip: (req.ip ?? "").slice(0, 64) || null,
      },
    })
    .catch((err) => console.error("Audit log write failed:", (err as Error).message));
};

/** অনেকগুলো profile-এর কাজ — নাম (প্রথম ২০টা) সহ একটা লাইন */
export const auditProfiles = async (req: Request, action: string, ids: string[], details?: Record<string, unknown>) => {
  const ws = req.ws;
  if (!ws || !ids.length) return;
  try {
    const rows = await prisma.profile.findMany({
      where: { id: { in: ids.slice(0, 500) }, userId: ws.ownerId },
      select: { id: true, name: true },
    });
    const names = rows.map((r) => r.name || "Untitled profile");
    if (rows.length === 1) {
      audit(req, action, { type: "profile", id: rows[0].id, name: names[0] }, details);
    } else {
      audit(req, action, { type: "profile", name: `${rows.length} profiles` }, { ...details, count: rows.length, names: names.slice(0, 20) });
    }
  } catch (err) {
    console.error("Audit log write failed:", (err as Error).message);
  }
};

/** একটা profile-এর নাম (মোছার আগে ধরে রাখতে) */
export const profileName = async (ownerId: string, id: string) =>
  (await prisma.profile.findFirst({ where: { id, userId: ownerId }, select: { name: true } }))?.name || "Untitled profile";

// ─── পড়া (Owner / Admin) ─────────────────────────────────────

const PAGE = 50;

export const listAudit = async (
  ownerId: string,
  opts: { cursor?: string; paging?: Paging; category?: string; actor?: string; q?: string },
) => {
  const where: Prisma.AuditLogWhereInput = { ownerId };
  if (opts.category) where.action = { startsWith: `${opts.category}.` };
  if (opts.actor) where.actorEmail = opts.actor;
  if (opts.q) where.targetName = { contains: opts.q, mode: "insensitive" };

  const select = {
      id: true,
      actorEmail: true,
      action: true,
      targetType: true,
      targetId: true,
      targetName: true,
      details: true,
      ip: true,
      createdAt: true,
  } as const;
  const orderBy: Prisma.AuditLogOrderByWithRelationInput[] = [{ createdAt: "desc" }, { id: "desc" }];
  if (opts.paging) {
    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({ where, orderBy, select, ...pageArgs(opts.paging) }),
      prisma.auditLog.count({ where }),
    ]);
    return paged(items, total, opts.paging);
  }
  // "Load more" (desktop app 0.1.0)
  const rows = await prisma.auditLog.findMany({
    where,
    orderBy,
    take: PAGE + 1,
    ...(opts.cursor ? { cursor: { id: opts.cursor }, skip: 1 } : {}),
    select,
  });
  const hasMore = rows.length > PAGE;
  const items = hasMore ? rows.slice(0, PAGE) : rows;
  return { items, nextCursor: hasMore ? items[items.length - 1].id : null };
};

/** Filter-এর জন্য — কে কে কাজ করেছে */
export const auditActors = async (ownerId: string) =>
  (
    await prisma.auditLog.findMany({
      where: { ownerId },
      distinct: ["actorEmail"],
      select: { actorEmail: true },
      orderBy: { actorEmail: "asc" },
      take: 200,
    })
  ).map((r) => r.actorEmail);
