"use client";

import Link from "next/link";
import {
  Mail,
  Activity,
  Bug,
  Building2,
  CreditCard,
  FileText,
  Gift,
  Handshake,
  Flag,
  History,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  GalleryHorizontal,
  Package,
  Settings,
  ShieldAlert,
  UserCog,
  UserRound,
  Users,
} from "lucide-react";
import AppShell, { type NavGroup, type NavItem } from "@/components/layout/AppShell";
import { useAuth } from "@/provider/authProvider";
import { useApiData } from "@/lib/useApiData";
import { Loading } from "@/components/common/Panel";
import { canOpen, PLATFORM_ROLE_LABEL, type AdminSection } from "@/lib/roles";
import { useAdminCounts } from "./useAdminCounts";

// Each page shows only to the staff roles that can open it (the backend checks again)
const items: (NavItem & { section: AdminSection; group?: string })[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true, section: "dashboard" },
  { href: "/admin/users", label: "Users", icon: Users, section: "users", group: "Customers" },
  { href: "/admin/workspaces", label: "Workspaces", icon: Building2, section: "workspaces", group: "Customers" },
  { href: "/admin/tickets", label: "Support tickets", icon: LifeBuoy, section: "tickets", group: "Customers" },
  { href: "/admin/abuse", label: "Abuse reports", icon: Flag, section: "abuse", group: "Customers" },
  { href: "/admin/billing", label: "Billing", icon: CreditCard, section: "billing", group: "Money" },
  { href: "/admin/sales", label: "Sales", icon: Handshake, section: "sales", group: "Money" },
  { href: "/admin/referrals", label: "Referrals", icon: Gift, section: "referrals", group: "Money" },
  { href: "/admin/plans", label: "Plans", icon: Layers, section: "plans", group: "Money" },
  { href: "/admin/content", label: "Content", icon: FileText, section: "content", group: "Product" },
  { href: "/admin/emails", label: "Emails", icon: Mail, section: "emails", group: "Customers" },
  { href: "/admin/banners", label: "Offer banners", icon: GalleryHorizontal, section: "banners", group: "Product" },
  { href: "/admin/announcements", label: "Announcements", icon: Megaphone, section: "announcements", group: "Product" },
  { href: "/admin/releases", label: "Releases", icon: Package, section: "releases", group: "Product" },
  { href: "/admin/settings", label: "Settings", icon: Settings, section: "settings", group: "DiceLogin" },
  { href: "/admin/system", label: "System", icon: Activity, section: "system", group: "DiceLogin" },
  { href: "/admin/errors", label: "App errors", icon: Bug, section: "errors", group: "DiceLogin" },
  { href: "/admin/staff", label: "Staff", icon: UserCog, section: "staff", group: "DiceLogin" },
  { href: "/admin/log", label: "Admin log", icon: History, section: "log", group: "DiceLogin" },
];

function TwoFactorGate() {
  return (
    <div className="mx-auto mt-16 max-w-md rounded-lg border border-border bg-card p-8 text-center">
      <span className="mx-auto flex size-11 items-center justify-center rounded-xl bg-warning/10 text-warning">
        <ShieldAlert size={20} />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-foreground">Turn on two-step sign-in first</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Two-step sign-in is required for staff accounts (Admin → Settings). Turn it on to open the admin area.
      </p>
      <Link href="/account/security" className="btn-primary mt-6">
        Set it up
      </Link>
    </div>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  // two-step sign-in is required only when Admin → Settings says so
  const staffRule = useApiData<{ twoFactorRequired: boolean }>(user && !user.twoFactorEnabled ? "/admin/me" : null);
  const ready = !!user && (user.twoFactorEnabled || staffRule.data?.twoFactorRequired === false);
  const counts = useAdminCounts(ready);
  const badges: Partial<Record<AdminSection, NavItem["badge"]>> = {
    billing: { count: counts.payments ?? 0, label: "payments to check" },
    tickets: { count: counts.tickets ?? 0, label: "tickets waiting for a reply" },
    abuse: { count: counts.abuse ?? 0, label: "new reports" },
    sales: { count: counts.leads ?? 0, label: "new Custom plan requests" },
    errors: { count: counts.errors24h ?? 0, label: "error reports in 24 hours", tone: "muted" },
  };
  const visible = items.filter((i) => canOpen(user?.role, i.section)).map((i) => ({ ...i, badge: badges[i.section] }));
  const groups = [...new Set(visible.map((i) => i.group))];
  const nav: NavGroup[] = groups.map((g) => ({ title: g, items: visible.filter((i) => i.group === g) }));

  return (
    <AppShell
      area="Admin"
      nav={nav}
      headerExtra={
        <>
          {user && (
            <span className="hidden rounded-sm bg-primary-soft px-2 py-0.5 text-xs font-medium text-primary sm:inline">
              {PLATFORM_ROLE_LABEL[user.role]}
            </span>
          )}
          <Link href="/account" className="hidden items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground sm:flex">
            <UserRound size={14} /> My account
          </Link>
        </>
      }
    >
      {ready ? children : staffRule.data || staffRule.error ? <TwoFactorGate /> : <Loading />}
    </AppShell>
  );
}
