"use client";

import Link from "next/link";
import { LayoutDashboard, UserRound } from "lucide-react";
import AppShell, { type NavGroup, type NavItem } from "@/components/layout/AppShell";
import { useAuth } from "@/provider/authProvider";
import { canOpen, PLATFORM_ROLE_LABEL, type AdminSection } from "@/lib/roles";

// Pages are added here as they are built; each shows only to the staff roles that can open it
const items: (NavItem & { section: AdminSection; group?: string })[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true, section: "dashboard" },
];

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const visible = items.filter((i) => canOpen(user?.role, i.section));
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
      {children}
    </AppShell>
  );
}
