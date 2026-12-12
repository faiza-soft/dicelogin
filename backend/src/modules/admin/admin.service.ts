import crypto from "crypto";
import bcrypt from "bcrypt";
import { Prisma, Role } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { isStaffRole, type StaffRole } from "../../middlewares/staff.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { liftExpiredBlocks } from "../../shared/utils/suspension.js";

// Admin area — DiceLogin staff look after customer accounts.
// Staff never see passwords, cookies, proxy passwords or 2FA secrets: every select below is explicit.

const DAY = 24 * 60 * 60 * 1000;

// ─── Dashboard ───────────────────────────────────────────────

export const adminStats = async () => {
  await liftExpiredBlocks();
  const now = Date.now();
  const d7 = new Date(now - 7 * DAY);
  const d30 = new Date(now - 30 * DAY);
  const [users, verified, suspended, new7, new30, active7, profiles, teams, staff, signups] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({ where: { isVerified: true } }),
    prisma.user.count({ where: { suspendedAt: { not: null } } }),
    prisma.user.count({ where: { isVerified: true, createdAt: { gte: d7 } } }),
    prisma.user.count({ where: { isVerified: true, createdAt: { gte: d30 } } }),
    prisma.device.findMany({ where: { lastSeenAt: { gte: d7 }, revokedAt: null }, distinct: ["userId"], select: { userId: true } }),
    prisma.profile.count({ where: { deletedAt: null } }),
    prisma.teamMember.findMany({ where: { status: "active" }, distinct: ["ownerId"], select: { ownerId: true } }),
    prisma.user.count({ where: { role: { not: "USER" } } }),
    prisma.$queryRaw<{ day: Date; count: bigint }[]>`
      SELECT date_trunc('day', "createdAt") AS day, COUNT(*)::bigint AS count
      FROM "User" WHERE "isVerified" = true AND "createdAt" >= ${d30}
      GROUP BY 1 ORDER BY 1`,
  ]);

  // every day of the last 30, zeros included
  const byDay = new Map(signups.map((s) => [s.day.toISOString().slice(0, 10), Number(s.count)]));
  const days = Array.from({ length: 30 }, (_, i) => {
    const d = new Date(now - (29 - i) * DAY).toISOString().slice(0, 10);
    return { day: d, signups: byDay.get(d) ?? 0 };
  });

  return {
    users: { total: users, verified, suspended, new7, new30, active7: active7.length },
    profiles,
    teams: teams.length,
    staff,
    signups: days,
  };
};

// ─── Users ───────────────────────────────────────────────────

const userListSelect = {
  id: true,
  email: true,
  role: true,
  isVerified: true,
  createdAt: true,
  suspendedAt: true,
  suspendedUntil: true,
  twoFactorEnabledAt: true,
  _count: { select: { profiles: { where: { deletedAt: null } }, teamMembers: { where: { status: "active" } } } },
} as const;

/** Column order for the users list: "email", "createdAt" or "profiles", "-" first for newest/largest first */
export const USER_SORTS = ["email", "-email", "createdAt", "-createdAt", "profiles", "-profiles"] as const;
type UserSort = (typeof USER_SORTS)[number];

const userOrder = (sort: UserSort | undefined): Prisma.UserOrderByWithRelationInput[] => {
  const s = sort ?? "-createdAt";
  const dir = s.startsWith("-") ? "desc" : "asc";
  const key = s.replace(/^-/, "");
  const first: Prisma.UserOrderByWithRelationInput =
    key === "email" ? { email: dir } : key === "profiles" ? { profiles: { _count: dir } } : { createdAt: dir };
  return [first, { id: dir }];
};

export const listUsers = async (opts: { q?: string; status?: string; role?: string; sort?: UserSort; paging: Paging }) => {
  await liftExpiredBlocks();
  const where: Prisma.UserWhereInput = {};
  if (opts.q) where.email = { contains: opts.q, mode: "insensitive" };
  if (opts.status === "suspended") where.suspendedAt = { not: null };
  if (opts.status === "unverified") where.isVerified = false;
  if (opts.status === "active") where.AND = [{ suspendedAt: null }, { isVerified: true }];
  if (opts.role === "staff") where.role = { not: "USER" };
  else if (opts.role && opts.role in Role) where.role = opts.role as Role;

  const [rows, total] = await Promise.all([
    prisma.user.findMany({ where, select: userListSelect, orderBy: userOrder(opts.sort), ...pageArgs(opts.paging) }),
    prisma.user.count({ where }),
  ]);
  const items = rows.map(({ _count, twoFactorEnabledAt, ...u }) => ({
    ...u,
    twoFactor: !!twoFactorEnabledAt,
    profiles: _count.profiles,
    members: _count.teamMembers,
  }));
  return paged(items, total, opts.paging);
};

/** Finance looks after money: it doesn't see where and on what a customer signs in */
export const getUser = async (id: string, viewerRole?: string) => {
  const seesSignIns = viewerRole !== "FINANCE";
  await liftExpiredBlocks();
  const since = new Date(Date.now() - 30 * DAY);
  const user = await prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      role: true,
      isVerified: true,
      createdAt: true,
      updatedAt: true,
      suspendedAt: true,
      suspendReason: true,
      suspendedUntil: true,
      twoFactorEnabledAt: true,
      subscription: {
        select: {
          planId: true,
          interval: true,
          status: true,
          currentPeriodEnd: true,
          cancelAtPeriodEnd: true,
          note: true,
          plan: { select: { name: true } },
        },
      },
      devices: {
        where: { revokedAt: null, lastSeenAt: { gte: since } },
        select: { id: true, name: true, client: true, lastSeenAt: true, lastIp: true, createdAt: true },
        orderBy: { lastSeenAt: "desc" },
        take: 50,
      },
      teamMembers: {
        where: { status: { in: ["active", "pending"] } },
        select: { id: true, email: true, role: true, status: true, joinedAt: true },
        orderBy: { invitedAt: "asc" },
        take: 200,
      },
      memberships: {
        where: { status: "active" },
        select: { role: true, joinedAt: true, owner: { select: { id: true, email: true } } },
        take: 50,
      },
      _count: {
        select: {
          profiles: { where: { deletedAt: null } },
          profileGroups: true,
          savedProxies: true,
          extensions: true,
        },
      },
    },
  });
  if (!user) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  const { _count, twoFactorEnabledAt, teamMembers, memberships, devices, ...rest } = user;
  const loginEvents = seesSignIns
    ? await prisma.loginEvent.findMany({
        where: { userId: id },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: { id: true, result: true, twoFactor: true, ip: true, device: true, client: true, createdAt: true },
      })
    : undefined;
  return {
    ...rest,
    ...(seesSignIns ? { devices, loginEvents } : {}),
    twoFactor: !!twoFactorEnabledAt,
    twoFactorEnabledAt,
    usage: { profiles: _count.profiles, groups: _count.profileGroups, proxies: _count.savedProxies, extensions: _count.extensions },
    team: teamMembers,
    memberOf: memberships.map((m) => ({ ownerId: m.owner.id, ownerEmail: m.owner.email, role: m.role, joinedAt: m.joinedAt })),
  };
};

/** Staff can act on customers; only a super admin can act on other staff */
export const assertCanActOn = async (actor: { id: string; role: string }, targetId: string) => {
  if (actor.id === targetId) throw new AppError("You can't do this to your own account here.", 400, "SELF_ACTION");
  const target = await prisma.user.findUnique({ where: { id: targetId }, select: { id: true, email: true, role: true } });
  if (!target) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  if (target.role !== "USER" && actor.role !== "SUPER_ADMIN") {
    throw new AppError("Only a super admin can change another staff account.", 403, "STAFF_FORBIDDEN");
  }
  return target;
};

const revokeAllSessions = async (userId: string) => {
  const now = new Date();
  const [devices] = await prisma.$transaction([
    prisma.device.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
    prisma.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  return devices.count;
};

/** Block an account: for good (until staff unblock it), or until a set time */
export const suspendUser = async (id: string, reason: string, until?: Date | null) => {
  await prisma.user.update({ where: { id }, data: { suspendedAt: new Date(), suspendReason: reason, suspendedUntil: until ?? null } });
  // sign-out everywhere; profile locks expire by themselves
  return { signedOut: await revokeAllSessions(id) };
};

export const unsuspendUser = async (id: string) => {
  await prisma.user.update({ where: { id }, data: { suspendedAt: null, suspendReason: null, suspendedUntil: null } });
};

export const signOutEverywhere = async (id: string) => ({ signedOut: await revokeAllSessions(id) });

export const resetTwoFactor = async (id: string) => {
  await prisma.user.update({
    where: { id },
    data: {
      twoFactorSecret: null,
      twoFactorPendingSecret: null,
      twoFactorEnabledAt: null,
      twoFactorLastStep: null,
      twoFactorBackupCodes: [],
    },
  });
  return { signedOut: await revokeAllSessions(id) };
};

export const markVerified = async (id: string) => {
  await prisma.user.update({ where: { id }, data: { isVerified: true } });
};

const emailTaken = async (email: string, exceptId?: string) => {
  const other = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
  if (other && other.id !== exceptId) throw new AppError("Another account already uses that email.", 409, "EMAIL_TAKEN");
};

/** A readable one-time password: 4 groups of 4 letters and digits (no look-alikes) */
export const temporaryPassword = () => {
  const abc = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = crypto.randomBytes(16);
  return Array.from(bytes, (b) => abc[b % abc.length])
    .join("")
    .replace(/(.{4})(?!$)/g, "$1-");
};

/** A ready-to-use customer account (verified). Without a password, a temporary one is made and returned once. */
export const createCustomer = async (email: string, password?: string) => {
  await emailTaken(email);
  const plain = password || temporaryPassword();
  const user = await prisma.user.create({
    data: { email, password: await bcrypt.hash(plain, 10), isVerified: true },
    select: { id: true, email: true },
  });
  return { user, temporaryPassword: password ? null : plain };
};

/** New sign-in email; every session ends so the old address can't stay signed in */
export const changeEmail = async (id: string, email: string) => {
  await emailTaken(email, id);
  await prisma.user.update({ where: { id }, data: { email, isVerified: true } });
  return { signedOut: await revokeAllSessions(id) };
};

/** What else this account has: profiles, and — per staff role — tickets, billing and the admin log about it */
export const getUserRelated = async (id: string, viewer: { id: string; role: string }) => {
  const exists = await prisma.user.findUnique({ where: { id }, select: { id: true } });
  if (!exists) throw new AppError("User not found", 404, "USER_NOT_FOUND");
  const role = viewer.role;
  const seesTickets = ["SUPER_ADMIN", "ADMIN", "SUPPORT"].includes(role);
  const seesBilling = ["SUPER_ADMIN", "ADMIN", "FINANCE"].includes(role);
  const seesLog = ["SUPER_ADMIN", "ADMIN"].includes(role);
  const [profiles, tickets, invoices, payments, log] = await Promise.all([
    prisma.profile.findMany({
      where: { userId: id, deletedAt: null },
      select: {
        id: true,
        number: true,
        name: true,
        browserType: true,
        os: true,
        lastOpenedAt: true,
        createdAt: true,
        group: { select: { name: true } },
      },
      orderBy: [{ lastOpenedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 100,
    }),
    seesTickets
      ? prisma.supportTicket.findMany({
          where: { userId: id },
          select: { id: true, number: true, subject: true, status: true, priority: true, lastMessageAt: true },
          orderBy: { lastMessageAt: "desc" },
          take: 20,
        })
      : null,
    seesBilling
      ? prisma.invoice.findMany({
          where: { userId: id },
          select: { id: true, number: true, description: true, total: true, currency: true, status: true, createdAt: true, paidAt: true },
          orderBy: { createdAt: "desc" },
          take: 20,
        })
      : null,
    seesBilling
      ? prisma.paymentSubmission.findMany({
          where: { userId: id },
          select: { id: true, coin: true, network: true, txId: true, status: true, amountReceived: true, createdAt: true, invoice: { select: { number: true } } },
          orderBy: { createdAt: "desc" },
          take: 20,
        })
      : null,
    seesLog
      ? prisma.adminAuditLog.findMany({
          // an admin sees only their own actions in the admin log, here too
          where: { targetId: id, ...(role === "SUPER_ADMIN" ? {} : { actorId: viewer.id }) },
          select: { id: true, action: true, actorEmail: true, details: true, createdAt: true },
          orderBy: { createdAt: "desc" },
          take: 20,
        })
      : null,
  ]);
  return { profiles, tickets, invoices, payments, log };
};

export const signOutOneDevice = async (userId: string, deviceId: string) => {
  const now = new Date();
  const device = await prisma.device.findFirst({ where: { id: deviceId, userId, revokedAt: null }, select: { id: true, name: true } });
  if (!device) throw new AppError("That device is already signed out.", 404, "DEVICE_NOT_FOUND");
  await prisma.$transaction([
    prisma.device.update({ where: { id: device.id }, data: { revokedAt: now } }),
    prisma.refreshToken.updateMany({ where: { deviceId: device.id, revokedAt: null }, data: { revokedAt: now } }),
  ]);
  return device;
};

// ─── Workspaces (an account with its profiles and team) ──────

export const listWorkspaces = async (opts: { q?: string; paging: Paging }) => {
  await liftExpiredBlocks();
  const where: Prisma.UserWhereInput = {
    isVerified: true,
    OR: [{ profiles: { some: { deletedAt: null } } }, { teamMembers: { some: { status: "active" } } }],
    ...(opts.q ? { email: { contains: opts.q, mode: "insensitive" } } : {}),
  };
  const [rows, total] = await Promise.all([prisma.user.findMany({
    where,
    select: {
      id: true,
      email: true,
      createdAt: true,
      suspendedAt: true,
      _count: {
        select: {
          profiles: { where: { deletedAt: null } },
          teamMembers: { where: { status: "active" } },
          profileGroups: true,
        },
      },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    ...pageArgs(opts.paging),
  }), prisma.user.count({ where })]);
  const items = rows.map(({ _count, ...w }) => ({
    ...w,
    profiles: _count.profiles,
    members: _count.teamMembers + 1,
    groups: _count.profileGroups,
  }));
  return paged(items, total, opts.paging);
};

/** One workspace: its owner, team (with invites), groups and newest profiles */
export const getWorkspace = async (ownerId: string) => {
  await liftExpiredBlocks();
  const owner = await prisma.user.findUnique({
    where: { id: ownerId },
    select: {
      id: true,
      email: true,
      createdAt: true,
      suspendedAt: true,
      subscription: { select: { status: true, currentPeriodEnd: true, plan: { select: { name: true } } } },
      _count: { select: { profiles: { where: { deletedAt: null } }, profileGroups: true, savedProxies: true } },
    },
  });
  if (!owner) throw new AppError("Workspace not found", 404, "WORKSPACE_NOT_FOUND");
  const [members, groups, profiles] = await Promise.all([
    prisma.teamMember.findMany({
      where: { ownerId },
      select: { id: true, userId: true, email: true, role: true, status: true, invitedAt: true, joinedAt: true, _count: { select: { groups: true } } },
      orderBy: [{ status: "asc" }, { invitedAt: "asc" }],
      take: 500,
    }),
    prisma.profileGroup.findMany({
      where: { userId: ownerId },
      select: { id: true, name: true, color: true, _count: { select: { profiles: { where: { deletedAt: null } } } } },
      orderBy: { name: "asc" },
      take: 500,
    }),
    prisma.profile.findMany({
      where: { userId: ownerId, deletedAt: null },
      select: { id: true, number: true, name: true, browserType: true, os: true, lastOpenedAt: true, group: { select: { name: true } } },
      orderBy: [{ lastOpenedAt: { sort: "desc", nulls: "last" } }, { createdAt: "desc" }],
      take: 100,
    }),
  ]);
  const { _count, ...o } = owner;
  return {
    owner: o,
    usage: { profiles: _count.profiles, groups: _count.profileGroups, proxies: _count.savedProxies },
    members: members.map(({ _count: c, ...m }) => ({ ...m, groups: c.groups })),
    groups: groups.map(({ _count: c, ...g }) => ({ ...g, profiles: c.profiles })),
    profiles,
  };
};

/** Remove someone from a workspace's team, or take back an invite */
export const removeWorkspaceMember = async (ownerId: string, memberId: string) => {
  const member = await prisma.teamMember.findFirst({ where: { id: memberId, ownerId }, select: { id: true, email: true, status: true, role: true } });
  if (!member) throw new AppError("That person isn't in this team any more.", 404, "MEMBER_NOT_FOUND");
  await prisma.teamMember.delete({ where: { id: member.id } });
  return member;
};

// ─── Staff ───────────────────────────────────────────────────

export const listStaff = () =>
  prisma.user.findMany({
    where: { role: { not: "USER" } },
    select: { id: true, email: true, role: true, createdAt: true, twoFactorEnabledAt: true, suspendedAt: true },
    orderBy: { email: "asc" },
  });

/** Give a staff role (or USER to remove). Keeps at least one super admin. */
export const setStaffRole = async (actorId: string, target: { email?: string; id?: string }, role: Role) => {
  const user = await prisma.user.findFirst({
    where: target.id ? { id: target.id } : { email: { equals: target.email ?? "", mode: "insensitive" } },
    select: { id: true, email: true, role: true, isVerified: true },
  });
  if (!user || !user.isVerified) throw new AppError("No verified DiceLogin account with that email.", 404, "USER_NOT_FOUND");
  if (user.id === actorId) throw new AppError("You can't change your own role.", 400, "SELF_ACTION");
  if (user.role === "SUPER_ADMIN" && role !== "SUPER_ADMIN") {
    const supers = await prisma.user.count({ where: { role: "SUPER_ADMIN" } });
    if (supers <= 1) throw new AppError("There must always be at least one super admin.", 400, "LAST_SUPER_ADMIN");
  }
  await prisma.user.update({ where: { id: user.id }, data: { role } });
  // isAuth reads the role from the database on every request, so this applies right away
  return { id: user.id, email: user.email, from: user.role, to: role, staff: isStaffRole(role) };
};

export type { StaffRole };
