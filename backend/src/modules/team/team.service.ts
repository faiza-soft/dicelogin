import { TeamRole } from "@prisma/client";
import prisma from "../../database/prisma.js";
import AppError from "../../shared/errors/AppError.js";
import { withMemberRoom } from "../billing/billing.service.js";
import { sendInviteEmail } from "../../shared/utils/sendEmail.js";
import { resolveWorkspace, type Workspace } from "../../middlewares/workspace.js";

// Team / Members — owner-এর workspace-এ অন্যদের email দিয়ে invite।
// Invite পাওয়া মানুষ সেই email-এ login করে Team page থেকে accept করেন (link লাগে না)।

const MAX_MEMBERS = 100;

type SessionUser = { id: string; email: string };

const memberSelect = {
  id: true,
  email: true,
  role: true,
  status: true,
  invitedAt: true,
  joinedAt: true,
  groups: { select: { group: { select: { id: true, name: true, color: true } } } },
} as const;

type GroupRef = { id: string; name: string; color: string };

const shape = <T extends { groups: { group: GroupRef }[] }>(m: T): Omit<T, "groups"> & { groups: GroupRef[] } => ({
  ...m,
  groups: m.groups.map((g) => g.group),
});

/** Admin অন্য Admin-কে বদলাতে / বাদ দিতে / বানাতে পারেন না — শুধু Owner */
const assertCanTouch = (ws: Workspace, currentRole: TeamRole | null, nextRole?: TeamRole) => {
  if (ws.role === "OWNER") return;
  if (currentRole === "ADMIN" || nextRole === "ADMIN") {
    throw new AppError("Only the team owner can add, change or remove admins.", 403, "OWNER_ONLY");
  }
};

/** group id-গুলো এই workspace-এর কি না */
const ownedGroupIds = async (ownerId: string, groupIds: string[]) => {
  const unique = [...new Set(groupIds)];
  if (!unique.length) return [];
  const rows = await prisma.profileGroup.findMany({ where: { id: { in: unique }, userId: ownerId }, select: { id: true } });
  if (rows.length !== unique.length) throw new AppError("One of the groups was not found.", 400, "GROUP_NOT_FOUND");
  return unique;
};

// ─── Context (app শুরুতে) ────────────────────────────────────

export const getContext = async (user: SessionUser, requested?: string) => {
  let workspace: Workspace;
  let fallback = false;
  try {
    workspace = await resolveWorkspace(user, requested);
  } catch {
    // বাদ দেওয়া হয়েছে / ভুল id — নিজের workspace-এ ফেরা
    workspace = await resolveWorkspace(user);
    fallback = true;
  }

  const [memberships, invitations] = await Promise.all([
    prisma.teamMember.findMany({
      where: { userId: user.id, status: "active" },
      select: { ownerId: true, role: true, owner: { select: { email: true } } },
      orderBy: { joinedAt: "asc" },
    }),
    prisma.teamMember.findMany({
      where: { email: { equals: user.email, mode: "insensitive" }, status: "pending" },
      select: { id: true, role: true, invitedAt: true, owner: { select: { email: true } } },
      orderBy: { invitedAt: "desc" },
    }),
  ]);

  return {
    workspace,
    fallback,
    workspaces: [
      { ownerId: user.id, ownerEmail: user.email, role: "OWNER" as const },
      ...memberships.map((m) => ({ ownerId: m.ownerId, ownerEmail: m.owner.email, role: m.role })),
    ],
    invitations: invitations.map((i) => ({ id: i.id, role: i.role, invitedAt: i.invitedAt, ownerEmail: i.owner.email })),
  };
};

// ─── Members (Owner / Admin) ─────────────────────────────────

export const listMembers = async (ws: Workspace) => {
  const rows = await prisma.teamMember.findMany({
    where: { ownerId: ws.ownerId },
    select: memberSelect,
    orderBy: [{ status: "asc" }, { invitedAt: "asc" }],
  });
  return rows.map(shape);
};

export const inviteMember = async (ws: Workspace, input: { email: string; role: TeamRole; groupIds: string[] }) => {
  const email = input.email.trim().toLowerCase();
  if (email === ws.ownerEmail.toLowerCase()) throw new AppError("That's the team owner's email.", 400, "IS_OWNER");
  assertCanTouch(ws, null, input.role);

  const groupIds = input.role === "ADMIN" ? [] : await ownedGroupIds(ws.ownerId, input.groupIds);
  const member = await withMemberRoom(ws.ownerId, async (tx, assertRoom) => {
    const count = await tx.teamMember.count({ where: { ownerId: ws.ownerId } });
    if (count >= MAX_MEMBERS) throw new AppError(`A team can have up to ${MAX_MEMBERS} members.`, 400, "MEMBER_LIMIT");
    const exists = await tx.teamMember.findUnique({ where: { ownerId_email: { ownerId: ws.ownerId, email } } });
    if (exists) throw new AppError("This person is already in the team or invited.", 409, "ALREADY_INVITED");
    await assertRoom();
    return tx.teamMember.create({
      data: {
        ownerId: ws.ownerId,
        email,
        role: input.role,
        groups: { create: groupIds.map((groupId) => ({ groupId })) },
      },
      select: memberSelect,
    });
  });

  // Email না গেলেও invite থাকে — সেই email-এ login করলেই দেখা যায়
  let emailed = true;
  try {
    await sendInviteEmail(email, ws.ownerEmail, input.role);
  } catch (err) {
    emailed = false;
    console.error("Invite email failed:", (err as Error).message);
  }
  return { member: shape(member), emailed };
};

export const updateMember = async (ws: Workspace, id: string, input: { role: TeamRole; groupIds: string[] }) => {
  const member = await prisma.teamMember.findFirst({ where: { id, ownerId: ws.ownerId } });
  if (!member) throw new AppError("Member not found", 404, "MEMBER_NOT_FOUND");
  assertCanTouch(ws, member.role, input.role);
  const groupIds = input.role === "ADMIN" ? [] : await ownedGroupIds(ws.ownerId, input.groupIds);

  await prisma.$transaction([
    prisma.teamMemberGroup.deleteMany({ where: { memberId: id } }),
    prisma.teamMember.update({
      where: { id },
      data: { role: input.role, groups: { create: groupIds.map((groupId) => ({ groupId })) } },
    }),
  ]);
  const updated = await prisma.teamMember.findUniqueOrThrow({ where: { id }, select: memberSelect });
  return shape(updated);
};

export const removeMember = async (ws: Workspace, id: string) => {
  const member = await prisma.teamMember.findFirst({ where: { id, ownerId: ws.ownerId } });
  if (!member) throw new AppError("Member not found", 404, "MEMBER_NOT_FOUND");
  assertCanTouch(ws, member.role);
  await prisma.teamMember.delete({ where: { id } });
  return { removed: true, email: member.email };
};

// ─── নিজের invitation / team ─────────────────────────────────

export const acceptInvitation = async (user: SessionUser, id: string) => {
  const invite = await prisma.teamMember.findFirst({
    where: { id, status: "pending", email: { equals: user.email, mode: "insensitive" } },
  });
  if (!invite) throw new AppError("Invitation not found", 404, "INVITE_NOT_FOUND");
  if (invite.ownerId === user.id) throw new AppError("You can't join your own team.", 400, "IS_OWNER");
  await prisma.teamMember.update({
    where: { id },
    data: { status: "active", userId: user.id, joinedAt: new Date() },
  });
  return { ownerId: invite.ownerId };
};

export const declineInvitation = async (user: SessionUser, id: string) => {
  const { count } = await prisma.teamMember.deleteMany({
    where: { id, status: "pending", email: { equals: user.email, mode: "insensitive" } },
  });
  if (!count) throw new AppError("Invitation not found", 404, "INVITE_NOT_FOUND");
  return { declined: true };
};

export const leaveTeam = async (user: SessionUser, ownerId: string) => {
  const { count } = await prisma.teamMember.deleteMany({ where: { ownerId, userId: user.id } });
  if (!count) throw new AppError("You are not in this team.", 404, "NOT_A_MEMBER");
  return { left: true };
};
