// Platform roles (DiceLogin staff) and workspace roles (inside a customer's team).
// Backend is the authority; these only decide what the UI shows.

export type PlatformRole = "SUPER_ADMIN" | "ADMIN" | "SUPPORT" | "FINANCE" | "USER";
export type WorkspaceRole = "OWNER" | "ADMIN" | "MANAGER" | "MEMBER";

export const STAFF_ROLES: PlatformRole[] = ["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE"];
export const isStaff = (role?: string | null) => !!role && STAFF_ROLES.includes(role as PlatformRole);

export const PLATFORM_ROLE_LABEL: Record<PlatformRole, string> = {
  SUPER_ADMIN: "Super admin",
  ADMIN: "Admin",
  SUPPORT: "Support",
  FINANCE: "Finance",
  USER: "Customer",
};

export const WORKSPACE_ROLE_LABEL: Record<WorkspaceRole, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  MANAGER: "Manager",
  MEMBER: "Member",
};

/** Admin area sections and the staff roles that can open them */
export type AdminSection =
  | "dashboard"
  | "users"
  | "workspaces"
  | "plans"
  | "billing"
  | "sales"
  | "referrals"
  | "tickets"
  | "emails"
  | "announcements"
  | "banners"
  | "releases"
  | "abuse"
  | "system"
  | "settings"
  | "content"
  | "errors"
  | "staff"
  | "log";

const ALL: PlatformRole[] = ["SUPER_ADMIN", "ADMIN", "SUPPORT", "FINANCE"];

export const ADMIN_ACCESS: Record<AdminSection, PlatformRole[]> = {
  dashboard: ALL,
  users: ALL,
  workspaces: ALL,
  plans: ["SUPER_ADMIN", "ADMIN", "FINANCE"],
  billing: ["SUPER_ADMIN", "ADMIN", "FINANCE"],
  sales: ALL,
  referrals: ["SUPER_ADMIN", "ADMIN", "FINANCE"],
  tickets: ["SUPER_ADMIN", "ADMIN", "SUPPORT"],
  emails: ["SUPER_ADMIN", "ADMIN"],
  announcements: ["SUPER_ADMIN", "ADMIN"],
  banners: ["SUPER_ADMIN", "ADMIN"],
  releases: ["SUPER_ADMIN", "ADMIN"],
  abuse: ["SUPER_ADMIN", "ADMIN", "SUPPORT"],
  system: ["SUPER_ADMIN", "ADMIN"],
  settings: ["SUPER_ADMIN", "ADMIN"],
  content: ["SUPER_ADMIN", "ADMIN"],
  errors: ["SUPER_ADMIN", "ADMIN", "SUPPORT"],
  staff: ["SUPER_ADMIN"],
  log: ["SUPER_ADMIN", "ADMIN"],
};

export const canOpen = (role: string | null | undefined, section: AdminSection) =>
  !!role && ADMIN_ACCESS[section].includes(role as PlatformRole);

/** Account (portal) sections by workspace role */
export const CAN_MANAGE_TEAM: WorkspaceRole[] = ["OWNER", "ADMIN"];
