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
import { tr } from "@/i18n/t";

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
    label: tr("Browser"),
    items: [
      { id: "overview", label: tr("Overview"), icon: LayoutDashboard, path: "/dashboard", exact: true },
      { id: "profiles", label: tr("Profiles"), icon: AppWindow, path: "/dashboard/profiles" },
      { id: "groups", label: tr("Groups"), icon: Folder, path: "/dashboard/groups" },
      { id: "proxies", label: tr("Proxies"), icon: Globe, path: "/dashboard/proxies", need: "edit" },
      { id: "extensions", label: tr("Extensions"), icon: Puzzle, path: "/dashboard/extensions" },
      { id: "automation", label: tr("Automation"), icon: Workflow, path: "/dashboard/automation" },
    ],
  },
  {
    id: "team",
    label: tr("Team"),
    items: [
      { id: "members", label: tr("Members"), icon: Users, path: "/dashboard/team" },
      { id: "audit", label: tr("Audit log"), icon: ScrollText, path: "/dashboard/audit", need: "manage" },
    ],
  },
  {
    id: "account",
    label: tr("Account"),
    items: [
      { id: "billing", label: tr("Billing"), icon: CreditCard, path: `${SITE_URL}/account/billing`, external: true },
      { id: "settings", label: tr("Settings"), icon: Settings, path: "/dashboard/settings" },
      { id: "trash", label: tr("Trash"), icon: Trash2, path: "/dashboard/trash", need: "manage" },
    ],
  },
];

/** Header breadcrumb — path → trail */
export const pageTitles: Record<string, string[]> = {
  "/dashboard": [tr("Overview")],
  "/dashboard/profiles": [tr("Browser"), tr("Profiles")],
  "/dashboard/new-profiles": [tr("Browser"), tr("Profiles"), tr("New profile")],
  "/dashboard/groups": [tr("Browser"), tr("Groups")],
  "/dashboard/proxies": [tr("Browser"), tr("Proxies")],
  "/dashboard/extensions": [tr("Browser"), tr("Extensions")],
  "/dashboard/automation": [tr("Browser"), tr("Automation")],
  "/dashboard/trash": [tr("Account"), tr("Trash")],
  "/dashboard/settings": [tr("Account"), tr("Settings")],
  "/dashboard/team": [tr("Team"), tr("Members")],
  "/dashboard/audit": [tr("Team"), tr("Audit log")],
};

export const newProfileMenuItems = [
  { id: "identity", label: tr("Profile"), description: tr("A name, group, tags and notes so you can find this profile later.") },
  { id: "browser", label: tr("Browser & system"), description: tr("Which browser opens and which device it reports.") },
  { id: "network", label: tr("Network"), description: tr("Connect directly or through a proxy. If the proxy is down, the profile won't open.") },
  { id: "accounts", label: tr("Accounts & pages"), description: tr("Sites, pages and cookies for when the profile starts.") },
  { id: "privacy", label: tr("Privacy"), description: tr("Protect your IP address and choose the browser language.") },
  { id: "device", label: tr("Device"), description: tr("The screen, processor and other details sites can read. “Real” keeps this computer’s values.") },
  { id: "protection", label: tr("Protection"), description: tr("Experimental: change canvas, WebGL, audio and other values with page scripts. On for new DiceCore profiles.") },
  { id: "customize", label: tr("Customize"), description: tr("Bookmarks, what opens at start, colour, downloads and browser settings.") },
];

