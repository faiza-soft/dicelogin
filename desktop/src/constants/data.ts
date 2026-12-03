import {
  LayoutDashboard,
  AppWindow,
  Folder,
  Globe,
  Puzzle,
  Trash2,
  Users,
  ScrollText,
  CreditCard,
  Settings,
  Workflow,
  LucideIcon,
} from "lucide-react";

/** the website (plans, billing, account) */
export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || (process.env.NODE_ENV === "production" ? "https://dicelogin.com" : "http://localhost:3000")
).replace(/\/$/, "");

export type SidebarItem = {
  id: string;
  label: string;
  icon: LucideIcon;
  path: string;
  /** শুধু হুবহু path মিললে active (যেমন /dashboard) */
  exact?: boolean;
  /** page এখনো তৈরি হয়নি — disabled + "Soon" badge (dead link নয়) */
  soon?: boolean;
  /** website-এ থাকা page — user-এর browser-এ খোলে */
  external?: boolean;
  /** Team role অনুযায়ী লুকানো: edit = Owner/Admin/Manager, manage = Owner/Admin */
  need?: "edit" | "manage";
};

export type SidebarSection = {
  id: string;
  label: string;
  items: SidebarItem[];
};

// PROJECT_PLAN.md §9 অনুযায়ী navigation structure
export const sidebarSections: SidebarSection[] = [
  {
    id: "browser",
    label: "Browser",
    items: [
      { id: "overview", label: "Overview", icon: LayoutDashboard, path: "/dashboard", exact: true },
      { id: "profiles", label: "Profiles", icon: AppWindow, path: "/dashboard/profiles" },
      { id: "groups", label: "Groups", icon: Folder, path: "/dashboard/groups" },
      { id: "proxies", label: "Proxies", icon: Globe, path: "/dashboard/proxies", need: "edit" },
      { id: "extensions", label: "Extensions", icon: Puzzle, path: "/dashboard/extensions" },
      { id: "automation", label: "Automation", icon: Workflow, path: "/dashboard/automation" },
    ],
  },
  {
    id: "team",
    label: "Team",
    items: [
      { id: "members", label: "Members", icon: Users, path: "/dashboard/team" },
      { id: "audit", label: "Audit log", icon: ScrollText, path: "/dashboard/audit", need: "manage" },
    ],
  },
  {
    id: "account",
    label: "Account",
    items: [
      { id: "billing", label: "Billing", icon: CreditCard, path: `${SITE_URL}/account/billing`, external: true },
      { id: "settings", label: "Settings", icon: Settings, path: "/dashboard/settings" },
      { id: "trash", label: "Trash", icon: Trash2, path: "/dashboard/trash", need: "manage" },
    ],
  },
];

/** Header breadcrumb — path → trail */
export const pageTitles: Record<string, string[]> = {
  "/dashboard": ["Overview"],
  "/dashboard/profiles": ["Browser", "Profiles"],
  "/dashboard/new-profiles": ["Browser", "Profiles", "New profile"],
  "/dashboard/groups": ["Browser", "Groups"],
  "/dashboard/proxies": ["Browser", "Proxies"],
  "/dashboard/extensions": ["Browser", "Extensions"],
  "/dashboard/trash": ["Account", "Trash"],
  "/dashboard/settings": ["Account", "Settings"],
  "/dashboard/team": ["Team", "Members"],
  "/dashboard/audit": ["Team", "Audit log"],
};

export const newProfileMenuItems = [
  { id: "identity", label: "Profile", description: "A name, group, tags and notes so you can find this profile later." },
  { id: "browser", label: "Browser & system", description: "Which browser opens and which device it reports." },
  { id: "network", label: "Network", description: "Connect directly or through a proxy. If the proxy is down, the profile won't open." },
  { id: "accounts", label: "Accounts & pages", description: "Sites, pages and cookies for when the profile starts." },
  { id: "privacy", label: "Privacy", description: "Protect your IP address and choose the browser language." },
  { id: "device", label: "Device", description: "The screen, processor and other details sites can read. “Real” keeps this computer’s values." },
  { id: "protection", label: "Protection", description: "Experimental: change canvas, WebGL, audio and other values with page scripts. Off unless you turn it on." },
  { id: "customize", label: "Customize", description: "Bookmarks, what opens at start, colour, downloads and browser settings." },
];

