"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import { ExternalLink, LogOut, Menu, X } from "lucide-react";
import Logo from "@/components/brand/Logo";
import ThemeToggle from "@/components/theme/ThemeToggle";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/provider/authProvider";
import { cn } from "@/lib/utils";

export type NavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
  exact?: boolean;
  /** a count beside the label (things waiting); hidden at 0 */
  badge?: { count: number; label: string; tone?: "danger" | "muted" };
};
export type NavGroup = { title?: string; items: NavItem[] };

const isActive = (pathname: string, item: NavItem) =>
  item.exact ? pathname === item.href : pathname === item.href || pathname.startsWith(`${item.href}/`);

/** Sidebar + top bar used by /account and /admin */
export default function AppShell({
  area,
  nav,
  headerExtra,
  sidebarTop,
  children,
}: {
  area: string;
  nav: NavGroup[];
  /** right side of the top bar, before the user menu */
  headerExtra?: React.ReactNode;
  /** above the nav (e.g. workspace switcher) */
  sidebarTop?: React.ReactNode;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  const signOut = async () => {
    await logout();
    router.replace("/login");
  };

  const sidebar = (
    <nav className="flex h-full flex-col gap-5 overflow-y-auto px-3 py-4 custom-scrollbar">
      {sidebarTop}
      {nav.map((group, i) => (
        <div key={group.title ?? i} className="space-y-0.5">
          {group.title && (
            <p className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wide text-subtle-foreground">
              {group.title}
            </p>
          )}
          {group.items.map((item) => {
            const active = isActive(pathname, item);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setOpen(false)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex h-9 items-center gap-2.5 rounded-md px-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon size={16} className="shrink-0" />
                <span className="min-w-0 flex-1 truncate">{item.label}</span>
                {!!item.badge?.count && (
                  <span
                    title={`${item.badge.count.toLocaleString()} ${item.badge.label}`}
                    className={cn(
                      "ml-auto min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-5 tabular-nums",
                      item.badge.tone === "muted" ? "bg-muted text-muted-foreground" : "bg-primary text-primary-foreground",
                    )}
                  >
                    <span className="sr-only">, </span>
                    {item.badge.count > 99 ? "99+" : item.badge.count}
                    <span className="sr-only"> {item.badge.label}</span>
                  </span>
                )}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );

  return (
    <div className="flex min-h-screen bg-background">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-screen w-60 print:!hidden shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex">
        <div className="flex h-14 items-center gap-2 border-b border-sidebar-border px-4">
          <Link href="/" aria-label="DiceLogin home">
            <Logo height={24} />
          </Link>
          <span className="rounded-sm bg-muted px-1.5 py-0.5 text-[11px] font-medium text-muted-foreground">{area}</span>
        </div>
        {sidebar}
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 flex-col border-r border-sidebar-border bg-sidebar">
            <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-4">
              <Logo height={24} />
              <button aria-label="Close menu" onClick={() => setOpen(false)} className="text-muted-foreground">
                <X size={18} />
              </button>
            </div>
            {sidebar}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 print:hidden items-center gap-3 border-b border-border bg-card/90 px-4 backdrop-blur sm:px-6">
          <button
            aria-label="Open menu"
            onClick={() => setOpen(true)}
            className="inline-flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-accent lg:hidden"
          >
            <Menu size={18} />
          </button>
          <div className="flex-1" />
          {headerExtra}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                <span className="flex size-7 items-center justify-center rounded-full bg-primary-soft text-xs font-semibold uppercase text-primary">
                  {user?.email.charAt(0) ?? "?"}
                </span>
                <span className="hidden max-w-[200px] truncate text-foreground sm:block">{user?.email}</span>
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-64">
              <DropdownMenuLabel className="truncate font-normal text-muted-foreground">{user?.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              <div className="px-2 py-1.5">
                <ThemeToggle className="w-full justify-between" />
              </div>
              <DropdownMenuSeparator />
              <DropdownMenuItem asChild>
                <Link href="/">
                  <ExternalLink size={14} /> Website
                </Link>
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={signOut}>
                <LogOut size={14} /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {/* on very wide screens the page stays a readable width instead of stretching edge to edge */}
          <div className="mx-auto w-full max-w-[96rem]">{children}</div>
        </main>
      </div>
    </div>
  );
}
