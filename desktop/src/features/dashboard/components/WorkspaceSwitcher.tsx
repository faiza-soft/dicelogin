"use client";

import { ChevronsUpDown, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkspace, type WorkspaceRole } from "@/store/workspaceStore";
import { centerNarrow, hideNarrow } from "./sidebarMode";
import {
  DropdownMenu,
  DropdownMenuCheckItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { tr } from "@/i18n/t";

const ROLE_LABEL: Record<WorkspaceRole, string> = { OWNER: "Owner", ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member" };

/** Sidebar-এর উপরে — নিজের workspace ও যেসব team-এ আছি (একটার বেশি হলেই দেখায়) */
export default function WorkspaceSwitcher() {
  const ctx = useWorkspace((s) => s.ctx);
  const switchTo = useWorkspace((s) => s.switchTo);

  if (!ctx || ctx.workspaces.length < 2) return null;
  const current = ctx.workspace;
  const own = current.role === "OWNER";

  return (
    <div className="px-3 pt-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label={tr("Switch team")}
            title={own ? tr("My workspace") : current.ownerEmail}
            className={cn(
              "flex w-full items-center gap-2.5 rounded-md border border-sidebar-border bg-card px-2.5 py-2 text-left transition-colors hover:bg-accent data-[state=open]:bg-accent",
              centerNarrow,
            )}
          >
            <span
              className={cn(
                "flex size-7 shrink-0 items-center justify-center rounded-md",
                own ? "bg-muted text-muted-foreground" : "bg-primary-soft text-primary",
              )}
            >
              {own ? <User size={15} /> : <Users size={15} />}
            </span>
            <span className={cn("min-w-0 flex-1", hideNarrow)}>
              <span className="block truncate text-sm font-medium text-foreground">{own ? tr("My workspace") : current.ownerEmail}</span>
              <span className="block text-xs text-muted-foreground">{own ? tr("Your own profiles") : ROLE_LABEL[current.role]}</span>
            </span>
            <ChevronsUpDown size={14} className={cn("shrink-0 text-subtle-foreground", hideNarrow)} />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-(--radix-dropdown-menu-trigger-width) min-w-56">
          <DropdownMenuLabel>{tr("Switch to")}</DropdownMenuLabel>
          {ctx.workspaces.map((w) => {
            const active = w.ownerId === current.ownerId;
            const mine = w.role === "OWNER";
            return (
              <DropdownMenuCheckItem
                key={w.ownerId}
                checked={active}
                onSelect={() => !active && switchTo(w.ownerId)}
                className="h-auto py-1.5"
              >
                {mine ? <User size={14} /> : <Users size={14} />}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm text-foreground">{mine ? tr("My workspace") : w.ownerEmail}</span>
                  {!mine && <span className="block text-xs text-muted-foreground">{ROLE_LABEL[w.role]}</span>}
                </span>
              </DropdownMenuCheckItem>
            );
          })}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
