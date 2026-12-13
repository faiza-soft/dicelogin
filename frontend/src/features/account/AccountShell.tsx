"use client";

import Link from "next/link";
import {
  CreditCard,
  Download,
  Gift,
  History,
  KeyRound,
  LayoutDashboard,
  Layers,
  LifeBuoy,
  MonitorSmartphone,
  Shield,
  Users,
  BarChart3,
  Code2,
} from "lucide-react";
import AppShell, { type NavGroup, type NavItem } from "@/components/layout/AppShell";
import { useAuth } from "@/provider/authProvider";
import { CAN_MANAGE_TEAM, isStaff } from "@/lib/roles";
import { useWorkspace } from "./WorkspaceProvider";
import WorkspaceSwitcher from "./WorkspaceSwitcher";
import Announcements from "@/components/layout/Announcements";

export default function AccountShell({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  const { ctx } = useWorkspace();
  const role = ctx?.workspace.role;
  const manages = !!role && CAN_MANAGE_TEAM.includes(role);

  const teamItems: NavItem[] = [
    { href: "/account/workspaces", label: "Workspaces", icon: Layers },
    ...(manages
      ? [
          { href: "/account/team", label: "Team", icon: Users },
          { href: "/account/usage", label: "Usage", icon: BarChart3 },
          { href: "/account/api", label: "API and webhooks", icon: Code2 },
          { href: "/account/audit", label: "Audit log", icon: History },
        ]
      : []),
  ];

  const nav: NavGroup[] = [
    { items: [{ href: "/account", label: "Overview", icon: LayoutDashboard, exact: true }] },
    { title: "Team", items: teamItems },
    {
      title: "You",
      items: [
        { href: "/account/billing", label: "Plan and billing", icon: CreditCard },
        { href: "/account/referrals", label: "Referrals", icon: Gift },
        { href: "/account/security", label: "Security", icon: KeyRound },
        { href: "/account/devices", label: "Devices", icon: MonitorSmartphone },
        { href: "/account/downloads", label: "Downloads", icon: Download },
        { href: "/account/support", label: "Support", icon: LifeBuoy },
      ],
    },
  ];

  return (
    <AppShell
      area="Account"
      nav={nav}
      sidebarTop={<WorkspaceSwitcher />}
      headerExtra={
        isStaff(user?.role) && (
          <Link href="/admin" className="hidden items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground sm:flex">
            <Shield size={14} /> Admin
          </Link>
        )
      }
    >
      <div className="space-y-4">
        <Announcements />
        {children}
      </div>
    </AppShell>
  );
}
