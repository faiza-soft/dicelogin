"use client";

import Link from "next/link";
import { LayoutDashboard, Shield } from "lucide-react";
import AppShell, { type NavGroup } from "@/components/layout/AppShell";
import { useAuth } from "@/provider/authProvider";
import { isStaff } from "@/lib/roles";

// Pages are added here as they are built (no links to pages that don't exist)
const nav: NavGroup[] = [{ items: [{ href: "/account", label: "Overview", icon: LayoutDashboard, exact: true }] }];

export default function AccountShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  return (
    <AppShell
      area="Account"
      nav={nav}
      headerExtra={
        isStaff(user?.role) && (
          <Link href="/admin" className="hidden items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground sm:flex">
            <Shield size={14} /> Admin
          </Link>
        )
      }
    >
      {children}
    </AppShell>
  );
}
