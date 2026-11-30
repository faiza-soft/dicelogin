"use client";

import { Check, ChevronsUpDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useAuth } from "@/provider/authProvider";
import { WORKSPACE_ROLE_LABEL } from "@/lib/roles";
import { useWorkspace } from "./WorkspaceProvider";

/** Which team the portal shows (own account or a team you were invited to) */
export default function WorkspaceSwitcher() {
  const { user } = useAuth();
  const { ctx, switchTo } = useWorkspace();
  if (!ctx) return <div className="h-12 rounded-md bg-muted" />;

  const current = ctx.workspace;
  const label = (ownerId: string, email: string) => (ownerId === user?.id ? "My account" : email);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex w-full items-center gap-2.5 rounded-md border border-border bg-card px-2.5 py-2 text-left hover:bg-accent">
          <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary-soft text-xs font-semibold uppercase text-primary">
            {current.ownerEmail.charAt(0)}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-foreground">{label(current.ownerId, current.ownerEmail)}</span>
            <span className="block text-xs text-muted-foreground">{WORKSPACE_ROLE_LABEL[current.role]}</span>
          </span>
          <ChevronsUpDown size={14} className="shrink-0 text-muted-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64">
        <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Switch team</DropdownMenuLabel>
        {ctx.workspaces.map((w) => (
          <DropdownMenuItem
            key={w.ownerId}
            onSelect={() => void switchTo(w.ownerId === user?.id ? null : w.ownerId)}
            className="flex items-center gap-2"
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate">{label(w.ownerId, w.ownerEmail)}</span>
              <span className="block text-xs text-muted-foreground">{WORKSPACE_ROLE_LABEL[w.role]}</span>
            </span>
            {w.ownerId === current.ownerId && <Check size={14} className="text-primary" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
