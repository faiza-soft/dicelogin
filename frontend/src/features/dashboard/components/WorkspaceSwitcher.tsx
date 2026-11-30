"use client";

import { useState } from "react";
import { Check, ChevronsUpDown, User, Users } from "lucide-react";
import { cn } from "@/lib/utils";
import { useWorkspace, type WorkspaceRole } from "@/store/workspaceStore";

const ROLE_LABEL: Record<WorkspaceRole, string> = { OWNER: "Owner", ADMIN: "Admin", MANAGER: "Manager", MEMBER: "Member" };

/** Sidebar-এর উপরে — নিজের workspace ও যেসব team-এ আছি (একটার বেশি হলেই দেখায়) */
export default function WorkspaceSwitcher() {
  const ctx = useWorkspace((s) => s.ctx);
  const switchTo = useWorkspace((s) => s.switchTo);
  const [open, setOpen] = useState(false);

  if (!ctx || ctx.workspaces.length < 2) return null;
  const current = ctx.workspace;
  const own = current.role === "OWNER";

  return (
    <div className="relative px-3 pt-1" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setOpen(false)}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2.5 rounded-md border border-sidebar-border bg-card px-2.5 py-2 text-left transition-colors hover:bg-accent"
      >
        <span
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-md",
            own ? "bg-muted text-muted-foreground" : "bg-primary-soft text-primary",
          )}
        >
          {own ? <User size={15} /> : <Users size={15} />}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-medium text-foreground">{own ? "My workspace" : current.ownerEmail}</span>
          <span className="block text-xs text-muted-foreground">{own ? "Your own profiles" : ROLE_LABEL[current.role]}</span>
        </span>
        <ChevronsUpDown size={14} className="shrink-0 text-subtle-foreground" />
      </button>

      {open && (
        <ul
          role="listbox"
          aria-label="Switch team"
          className="absolute inset-x-3 z-30 mt-1 rounded-lg border border-border bg-popover p-1 shadow-lg"
        >
          {ctx.workspaces.map((w) => {
            const active = w.ownerId === current.ownerId;
            const mine = w.role === "OWNER";
            return (
              <li key={w.ownerId}>
                <button
                  type="button"
                  role="option"
                  aria-selected={active}
                  onClick={() => {
                    setOpen(false);
                    if (!active) switchTo(w.ownerId);
                  }}
                  className="flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left hover:bg-accent"
                >
                  {mine ? <User size={14} className="text-muted-foreground" /> : <Users size={14} className="text-muted-foreground" />}
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm text-foreground">{mine ? "My workspace" : w.ownerEmail}</span>
                    {!mine && <span className="block text-xs text-muted-foreground">{ROLE_LABEL[w.role]}</span>}
                  </span>
                  {active && <Check size={14} className="text-primary" />}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
