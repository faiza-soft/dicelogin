"use client";

import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { usePathname } from "next/navigation";
import { sidebarSections } from "@/constants/data";
import Logo from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { useCan, useWorkspace } from "@/store/workspaceStore";
import WorkspaceSwitcher from "./WorkspaceSwitcher";

export default function Sidebar() {
  // trailingSlash: true (static export) — "/dashboard/profiles/" → "/dashboard/profiles"
  const pathname = usePathname().replace(/\/+$/, "") || "/";
  const can = useCan();
  const invitations = useWorkspace((s) => s.ctx?.invitations.length ?? 0);

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground">
      {/* Brand */}
      <div className="flex h-14 items-center px-5">
        <Link href="/dashboard" aria-label="DiceLogin home">
          <Logo height={26} priority />
        </Link>
      </div>

      <WorkspaceSwitcher />

      {/* Navigation */}
      <nav className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pb-3 pt-4">
        {sidebarSections.map((section) => (
          <div key={section.id}>
            <p className="mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-subtle-foreground">
              {section.label}
            </p>
            <ul className="space-y-0.5">
              {section.items.filter((item) => !item.need || can[item.need]).map((item) => {
                const Icon = item.icon;
                const active = item.exact ? pathname === item.path : pathname === item.path || pathname.startsWith(item.path + "/");

                if (item.external) {
                  return (
                    <li key={item.id}>
                      <a
                        href={item.path}
                        target="_blank"
                        rel="noreferrer"
                        title="Opens in your browser"
                        className="flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors hover:bg-accent hover:text-foreground"
                      >
                        <Icon size={18} strokeWidth={1.75} />
                        <span className="flex-1">{item.label}</span>
                        <ExternalLink size={13} className="text-subtle-foreground" />
                      </a>
                    </li>
                  );
                }

                if (item.soon) {
                  return (
                    <li key={item.id}>
                      <span
                        aria-disabled
                        className="flex h-9 cursor-not-allowed items-center gap-3 rounded-md px-3 text-sm text-subtle-foreground"
                      >
                        <Icon size={18} strokeWidth={1.75} />
                        <span className="flex-1">{item.label}</span>
                        <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                          Soon
                        </span>
                      </span>
                    </li>
                  );
                }

                return (
                  <li key={item.id}>
                    <Link
                      href={item.path}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors",
                        active
                          ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground"
                          : "hover:bg-accent hover:text-foreground",
                      )}
                    >
                      <Icon size={18} strokeWidth={1.75} />
                      <span className="flex-1">{item.label}</span>
                      {item.id === "members" && invitations > 0 && (
                        <span
                          className="rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground"
                          title={`${invitations} invitation${invitations === 1 ? "" : "s"}`}
                        >
                          {invitations}
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
