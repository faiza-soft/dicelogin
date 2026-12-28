import net from "net";
import { Request, Response, NextFunction } from "express";
import prisma from "../database/prisma.js";
import AppError from "../shared/errors/AppError.js";

// Workspace = একটা account-এর profile, group, proxy। নিজের workspace-এ user Owner;
// team member হলে owner-এর workspace-এ তার role ও group access অনুযায়ী।
// Client "X-DiceLogin-Workspace: <ownerId>" পাঠায়; না পাঠালে নিজের workspace।

export type WorkspaceRole = "OWNER" | "ADMIN" | "MANAGER" | "MEMBER";

export type Workspace = {
  ownerId: string;
  ownerEmail: string;
  role: WorkspaceRole;
  /** null = সব group (Owner / Admin); নইলে শুধু এই group-গুলোর profile */
  groupIds: string[] | null;
  /** who is working in it (a member, or the owner) */
  userId?: string;
  /** a member's own profile limit in this team (null: none) */
  profileLimit?: number | null;
  /** what the owner (or an admin) allows this member; the owner may do everything */
  canDelete?: boolean;
  canExport?: boolean;
};

/** "1.2.3.4", "1.2.3.0/24", "2001:db8::/32" → a valid allowlist entry, or null */
export const parseIpRule = (raw: string) => {
  const text = raw.trim();
  const [addr, bits, extra] = text.split("/");
  const family = net.isIP(addr);
  if (!family || extra !== undefined) return null;
  if (bits === undefined) return addr;
  if (!/^\d{1,3}$/.test(bits) || Number(bits) > (family === 4 ? 32 : 128)) return null;
  return `${addr}/${Number(bits)}`;
};

/** Is this address in the list? (IPv4 written as IPv6, like ::ffff:1.2.3.4, counts as IPv4) */
export const ipAllowed = (ip: string | undefined, rules: string[]) => {
  if (!rules.length) return true;
  if (!ip) return false;
  const addr = ip.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "");
  const family = net.isIP(addr);
  if (!family) return false;
  const list = new net.BlockList();
  for (const r of rules) {
    const rule = parseIpRule(r);
    if (!rule) continue;
    const [a, bits] = rule.split("/");
    const type = net.isIP(a) === 6 ? "ipv6" : "ipv4";
    if (bits === undefined) list.addAddress(a, type);
    else list.addSubnet(a, Number(bits), type);
  }
  return list.check(addr, family === 6 ? "ipv6" : "ipv4");
};

const ID_RE = /^[a-z0-9]{10,40}$/i;

export const resolveWorkspace = async (user: { id: string; email: string }, requested?: string, ip?: string): Promise<Workspace> => {
  if (!requested || requested === user.id) {
    return { ownerId: user.id, ownerEmail: user.email, role: "OWNER", groupIds: null, userId: user.id, profileLimit: null, canDelete: true, canExport: true };
  }
  if (!ID_RE.test(requested)) throw new AppError("Unknown team.", 400, "INVALID_WORKSPACE");
  const membership = await prisma.teamMember.findFirst({
    where: { ownerId: requested, userId: user.id, status: "active" },
    include: { groups: { select: { groupId: true } }, owner: { select: { email: true, teamAllowedIps: true } } },
  });
  // সদস্য না (বা বাদ দেওয়া হয়েছে) — 403, যাতে app নিজের workspace-এ ফিরে যায়
  if (!membership) throw new AppError("You are not a member of this team.", 403, "NOT_A_MEMBER");
  // the owner allows members in only from some addresses (an office, a VPN)
  if (!ipAllowed(ip, membership.owner.teamAllowedIps)) {
    throw new AppError(
      `${membership.owner.email}'s team can only be used from approved internet addresses, and yours (${ip ?? "unknown"}) isn't one. Ask the team owner to add it.`,
      403,
      "TEAM_IP_NOT_ALLOWED",
    );
  }
  return {
    ownerId: membership.ownerId,
    ownerEmail: membership.owner.email,
    role: membership.role,
    groupIds: membership.role === "ADMIN" ? null : membership.groups.map((g) => g.groupId),
    userId: user.id,
    profileLimit: membership.profileLimit,
    canDelete: membership.canDelete,
    canExport: membership.canExport,
  };
};

/** isAuth-এর পরে — req.ws */
export const withWorkspace = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    // an API key always works in its owner's workspace
    req.ws = await resolveWorkspace(req.user!, req.apiKey ? undefined : req.get("x-dicelogin-workspace") || undefined, req.ip);
    next();
  } catch (err) {
    next(err);
  }
};

/** এই role-গুলো ছাড়া 403 */
export const requireRole =
  (...roles: WorkspaceRole[]) =>
  (req: Request, _res: Response, next: NextFunction) => {
    if (req.ws && roles.includes(req.ws.role)) return next();
    next(new AppError("You don't have permission to do this in this team.", 403, "FORBIDDEN"));
  };

/** a permission the owner can take away from a member (see TeamMember) */
export const requirePermission =
  (what: "delete" | "export") =>
  (req: Request, _res: Response, next: NextFunction) => {
    const allowed = what === "delete" ? req.ws?.canDelete : req.ws?.canExport;
    if (allowed !== false) return next();
    next(
      new AppError(
        what === "delete" ? "The team owner hasn't allowed you to delete profiles in this team." : "The team owner hasn't allowed you to export profiles or cookies from this team.",
        403,
        "FORBIDDEN",
      ),
    );
  };

export const CAN_EDIT: WorkspaceRole[] = ["OWNER", "ADMIN", "MANAGER"];
export const CAN_MANAGE: WorkspaceRole[] = ["OWNER", "ADMIN"];

/** এই profile (group) দেখা যায়? */
export const canSeeGroup = (ws: Workspace, groupId: string | null | undefined) =>
  ws.groupIds === null || (!!groupId && ws.groupIds.includes(groupId));

/**
 * Profile id-গুলো এই workspace-এর ও user দেখতে পায় — না হলে 404 (অন্যের profile আছে কি না জানানো হয় না)
 */
export const assertProfilesVisible = async (ws: Workspace, ids: unknown[]) => {
  const list = ids.filter((id): id is string => typeof id === "string" && !!id);
  if (!list.length) return;
  const rows = await prisma.profile.findMany({
    where: { id: { in: list }, userId: ws.ownerId },
    select: { id: true, groupId: true },
  });
  const visible = new Set(rows.filter((r) => canSeeGroup(ws, r.groupId)).map((r) => r.id));
  if (list.some((id) => !visible.has(id))) throw new AppError("Profile not found", 404, "PROFILE_NOT_FOUND");
};

/** Manager নতুন / বদলানো profile শুধু নিজের group-এ রাখতে পারেন */
export const assertGroupAllowed = (ws: Workspace, groupId: unknown) => {
  if (ws.groupIds === null) return;
  if (typeof groupId !== "string" || !ws.groupIds.includes(groupId)) {
    throw new AppError("Choose one of the groups you have access to.", 403, "GROUP_NOT_ALLOWED");
  }
};
