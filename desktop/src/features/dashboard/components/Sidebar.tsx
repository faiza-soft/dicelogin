"use client";

import Link from "next/link";
import { ExternalLink, PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { usePathname } from "next/navigation";
import { sidebarSections } from "@/constants/data";
import Logo from "@/components/brand/Logo";
import { cn } from "@/lib/utils";
import { useCan, useWorkspace } from "@/store/workspaceStore";
import { useTransfers } from "@/store/transferStore";
import WorkspaceSwitcher from "./WorkspaceSwitcher";
import { centerNarrow, hideNarrow, onlyNarrow, setSidebarMode, useSidebarMode } from "./sidebarMode";
import { tr, trn } from "@/i18n/t";

const itemClass = cn("relative flex h-9 items-center gap-3 rounded-md px-3 text-sm transition-colors", centerNarrow);

export default function Sidebar() {
  // trailingSlash: true (static export) — "/dashboard/profiles/" → "/dashboard/profiles"
  const pathname = usePathname().replace(/\/+$/, "") || "/";
  const can = useCan();
  const invitations = useWorkspace((s) => s.ctx?.invitations.length ?? 0);
  const transfers = useTransfers((s) => s.waiting);
  const mode = useSidebarMode();

  return (
    <aside
      data-mode={mode}
      className="group/side flex h-full w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] data-[mode=narrow]:w-16 max-xl:data-[mode=auto]:w-16"
    >
      {/* Brand */}
      <div className={cn("flex h-14 items-center px-5", centerNarrow)}>
        <Link href="/dashboard" aria-label={tr("DiceLogin home")}>
          <span className={hideNarrow}>
            <Logo height={26} priority />
          </span>
          <span className={onlyNarrow}>
            <Logo variant="mark" height={26} />
          </span>
        </Link>
      </div>

      <WorkspaceSwitcher />

      {/* Navigation */}
      <nav className="custom-scrollbar flex-1 space-y-5 overflow-y-auto px-3 pb-3 pt-4">
        {sidebarSections.map((section) => (
          <div key={section.id}>
            <p className={cn("mb-1.5 px-3 text-[11px] font-medium uppercase tracking-wider text-subtle-foreground", hideNarrow)}>
              {section.label}
            </p>
            <div className={cn("mx-2 mb-2 border-t border-sidebar-border", onlyNarrow)} />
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
                        title={tr("{label} — opens in your browser", { label: item.label })}
                        className={cn(itemClass, "hover:bg-accent hover:text-foreground")}
                      >
                        <Icon size={18} strokeWidth={1.75} className="shrink-0" />
                        <span className={cn("flex-1", hideNarrow)}>{item.label}</span>
                        <ExternalLink size={13} className={cn("text-subtle-foreground", hideNarrow)} />
                      </a>
                    </li>
                  );
                }

                if (item.soon) {
                  return (
                    <li key={item.id}>
                      <span aria-disabled title={tr("{label} — soon", { label: item.label })} className={cn(itemClass, "cursor-not-allowed text-subtle-foreground")}>
                        <Icon size={18} strokeWidth={1.75} className="shrink-0" />
                        <span className={cn("flex-1", hideNarrow)}>{item.label}</span>
                        <span className={cn("rounded-sm bg-muted px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground", hideNarrow)}>
                          {tr("Soon")}
                        </span>
                      </span>
                    </li>
                  );
                }

                return (
                  <li key={item.id}>
                    <Link
                      href={item.path}
                      title={item.label}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        itemClass,
                        active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "hover:bg-accent hover:text-foreground",
                      )}
                    >
                      <Icon size={18} strokeWidth={1.75} className="shrink-0" />
                      <span className={cn("flex-1", hideNarrow)}>{item.label}</span>
                      {(() => {
                        const n = item.id === "members" ? invitations : item.id === "profiles" ? transfers : 0;
                        if (n <= 0) return null;
                        return (
                          <span
                            className="rounded-full bg-primary px-1.5 text-[10px] font-semibold leading-4 text-primary-foreground group-data-[mode=narrow]/side:absolute group-data-[mode=narrow]/side:right-1 group-data-[mode=narrow]/side:top-0.5 max-xl:group-data-[mode=auto]/side:absolute max-xl:group-data-[mode=auto]/side:right-1 max-xl:group-data-[mode=auto]/side:top-0.5"
                            title={item.id === "members" ? trn(n, "{n} invitation waiting", "{n} invitations waiting") : trn(n, "{n} profile transfer waiting", "{n} profile transfers waiting")}
                          >
                            {n}
                          </span>
                        );
                      })()}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      {/* Narrow / wide */}
      <div className="border-t border-sidebar-border p-3">
        <button
          type="button"
          onClick={() => setSidebarMode("narrow")}
          title={tr("Show icons only")}
          className={cn(itemClass, "w-full text-muted-foreground hover:bg-accent hover:text-foreground", hideNarrow)}
        >
          <PanelLeftClose size={18} strokeWidth={1.75} className="shrink-0" />
          <span className="flex-1 text-left">{tr("Collapse")}</span>
        </button>
        <button
          type="button"
          onClick={() => setSidebarMode("wide")}
          title={tr("Show the menu names")}
          aria-label={tr("Expand the menu")}
          className={cn(itemClass, "w-full text-muted-foreground hover:bg-accent hover:text-foreground", onlyNarrow)}
        >
          <PanelLeftOpen size={18} strokeWidth={1.75} className="shrink-0" />
        </button>
      </div>
    </aside>
  );
}
