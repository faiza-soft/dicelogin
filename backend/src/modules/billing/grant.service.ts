import type { LimitGrant } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";

// Extra limits staff give one account by hand (Admin → a user's page): unlimited, a bigger size than the
// plan, or the API / cloud sync on a plan without them — paid or not. A limit given counts only when it's
// bigger than the plan's own, so a grant never takes anything away.

export const GRANT_FIELDS = ["profileLimit", "memberLimit", "syncStorageMb", "snapshotsKept", "apiRpm"] as const;
export type GrantField = (typeof GRANT_FIELDS)[number];
export type GrantInput = { [K in GrantField]: number | null } & { until: Date | null; reason: string };

type Limits = { [K in GrantField]: number };

/** The account's grant, if it's still running */
export const activeGrant = async (userId: string, now = new Date()) => {
  const g = await prisma.limitGrant.findUnique({ where: { userId } });
  return g && (!g.until || g.until > now) ? g : null;
};

/** The plan's limits with the grant on top (each limit: the bigger of the two) */
export const withGrant = <P extends Limits>(plan: P, grant: LimitGrant | null): P => {
  if (!grant) return plan;
  const out = { ...plan };
  for (const f of GRANT_FIELDS) {
    const given = grant[f];
    if (given !== null && given > (out[f] ?? 0)) out[f] = given;
  }
  return out;
};

export const getGrant = (userId: string) => prisma.limitGrant.findUnique({ where: { userId } });

export const setGrant = async (userId: string, input: GrantInput, by: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (GRANT_FIELDS.every((f) => input[f] === null)) throw new AppError("Give at least one limit.", 400, "EMPTY_GRANT");
  if (input.until && input.until <= new Date()) throw new AppError("The end date must be in the future.", 400, "INVALID_DATE");
  const data = { ...input, createdBy: by };
  const before = await prisma.limitGrant.findUnique({ where: { userId } });
  const grant = await prisma.limitGrant.upsert({ where: { userId }, create: { userId, ...data }, update: data });
  return { user, grant, before };
};

export const removeGrant = async (userId: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { id: true, email: true } });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  const { count } = await prisma.limitGrant.deleteMany({ where: { userId } });
  if (!count) throw new AppError("This account has no extra limits.", 404, "NO_GRANT");
  return { user };
};

/** What the customer sees about it (never the staff note) */
export const publicGrant = (g: LimitGrant | null) =>
  g ? { until: g.until, ...Object.fromEntries(GRANT_FIELDS.map((f) => [f, g[f]])) } : null;
