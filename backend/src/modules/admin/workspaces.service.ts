import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { pageArgs, paged, type Paging } from "../../shared/utils/paging.js";
import { liftExpiredBlocks } from "../../shared/utils/suspension.js";

// Admin → Workspaces: an account with its profiles and team.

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
