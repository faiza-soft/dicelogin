import { Prisma } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import type { GroupColor } from "../group/group.service.js";

// Profile statuses — where a profile is in its life ("New", "Active", "Banned"). One per profile;
// the workspace's list starts with four and can be changed.

export type StatusInput = { name: string; color?: GroupColor };

const MAX_STATUSES = 50;

const STARTING: { name: string; color: GroupColor }[] = [
  { name: "New", color: "blue" },
  { name: "Active", color: "green" },
  { name: "Warm-up", color: "amber" },
  { name: "Banned", color: "red" },
];

const uniqueName = (err: unknown): never => {
  if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
    throw new AppError("You already have a status with this name.", 409, "STATUS_NAME_TAKEN");
  }
  throw err;
};

/** The starting list, made once per workspace (the update waits for another request doing the same) */
const seed = (userId: string) =>
  prisma.$transaction(async (tx) => {
    const { count } = await tx.user.updateMany({ where: { id: userId, statusesSeeded: false }, data: { statusesSeeded: true } });
    if (count) await tx.profileStatus.createMany({ data: STARTING.map((s, order) => ({ ...s, order, userId })), skipDuplicates: true });
  });

const ensureSeeded = async (userId: string) => {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { statusesSeeded: true } });
  if (user && !user.statusesSeeded) await seed(userId);
};

export const findOwnedStatus = async (userId: string, id: string) => {
  const status = await prisma.profileStatus.findFirst({ where: { id, userId } });
  if (!status) throw new AppError("Status not found", 404, "STATUS_NOT_FOUND");
  return status;
};

export const listStatuses = async (userId: string) => {
  await ensureSeeded(userId);
  return prisma.profileStatus.findMany({
    where: { userId },
    select: { id: true, name: true, color: true, order: true },
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
  });
};

export const createStatus = async (userId: string, input: StatusInput) => {
  await ensureSeeded(userId);
  const { _count, _max } = await prisma.profileStatus.aggregate({ where: { userId }, _count: true, _max: { order: true } });
  if (_count >= MAX_STATUSES) throw new AppError(`You can have up to ${MAX_STATUSES} statuses.`, 400, "STATUS_LIMIT");
  return prisma.profileStatus
    .create({ data: { userId, name: input.name, color: input.color ?? "slate", order: (_max.order ?? -1) + 1 } })
    .catch(uniqueName);
};

export const updateStatus = async (userId: string, id: string, input: StatusInput) => {
  await findOwnedStatus(userId, id);
  return prisma.profileStatus.update({ where: { id }, data: { name: input.name, ...(input.color ? { color: input.color } : {}) } }).catch(uniqueName);
};

/** The profiles stay, without a status */
export const deleteStatus = async (userId: string, id: string) => {
  const status = await findOwnedStatus(userId, id);
  await prisma.profileStatus.delete({ where: { id } });
  return status;
};
