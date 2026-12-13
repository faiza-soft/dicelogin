import { Role } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { isStaffRole, type StaffRole } from "../../middlewares/staff.js";

// Admin → Staff (super admins): who works in the admin area, and their role.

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
