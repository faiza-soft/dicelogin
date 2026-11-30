import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";

// Groups — একটা profile একটা group-এ; group মুছলে profile-গুলো "No group" হয়ে যায়

export const GROUP_COLORS = ["slate", "red", "orange", "amber", "green", "teal", "blue", "violet", "pink"] as const;
export type GroupColor = (typeof GROUP_COLORS)[number];

export type GroupInput = { name: string; color?: GroupColor; remark?: string };

const MAX_GROUPS = 500;

const uniqueName = (err: unknown) => {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    throw new AppError("You already have a group with this name.", 409, "GROUP_NAME_TAKEN");
  }
  throw err;
};

export const findOwnedGroup = async (userId: string, id: string) => {
  const group = await prisma.profileGroup.findFirst({ where: { id, userId } });
  if (!group) throw new AppError("Group not found", 404, "GROUP_NOT_FOUND");
  return group;
};

export const listGroups = async (userId: string) => {
  const rows = await prisma.profileGroup.findMany({
    where: { userId },
    include: { _count: { select: { profiles: { where: { deletedAt: null } } } } },
    orderBy: { name: "asc" },
  });
  const ungrouped = await prisma.profile.count({ where: { userId, deletedAt: null, groupId: null } });
  return {
    groups: rows.map(({ _count, ...g }) => ({ ...g, profileCount: _count.profiles })),
    ungrouped,
  };
};

export const createGroup = async (userId: string, input: GroupInput) => {
  const count = await prisma.profileGroup.count({ where: { userId } });
  if (count >= MAX_GROUPS) throw new AppError(`You can have up to ${MAX_GROUPS} groups.`, 400, "GROUP_LIMIT");
  return prisma.profileGroup
    .create({ data: { userId, name: input.name, color: input.color ?? "slate", remark: input.remark ?? "" } })
    .catch(uniqueName);
};

export const updateGroup = async (userId: string, id: string, input: GroupInput) => {
  await findOwnedGroup(userId, id);
  return prisma.profileGroup
    .update({ where: { id }, data: { name: input.name, color: input.color ?? "slate", remark: input.remark ?? "" } })
    .catch(uniqueName);
};

/** Group মুছলেও profile থাকে (groupId → null) */
export const deleteGroup = async (userId: string, id: string) => {
  await findOwnedGroup(userId, id);
  await prisma.profileGroup.delete({ where: { id } });
  return { deleted: 1 };
};
