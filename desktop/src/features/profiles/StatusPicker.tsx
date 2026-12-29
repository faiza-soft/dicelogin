"use client";

import { Check, ChevronDown, Settings2 } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { groupDot } from "@/services/group.service";
import type { ProfileStatus } from "@/services/status.service";
import { tr } from "@/i18n/t";

function StatusLabel({ status }: { status: ProfileStatus | null }) {
  if (!status) return <span className="text-subtle-foreground">{tr("No status")}</span>;
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5">
      <span className={cn("size-2 shrink-0 rounded-full", groupDot(status.color))} />
      <span className="truncate">{status.name}</span>
    </span>
  );
}

/** A profile's status in the list; people who may edit change it right here */
export default function StatusPicker({
  value,
  statuses,
  canEdit,
  profileName,
  onChange,
  onManage,
}: {
  value: ProfileStatus | null;
  statuses: ProfileStatus[];
  canEdit: boolean;
  profileName: string;
  onChange: (status: ProfileStatus | null) => void;
  /** owner and admins: change the list of statuses */
  onManage?: () => void;
}) {
  if (!canEdit) return <StatusLabel status={value} />;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          aria-label={tr("Status of {profileName}: {status}", { profileName, status: value?.name ?? tr("none") })}
          className="-ml-1.5 inline-flex max-w-36 items-center gap-1 rounded-md px-1.5 py-1 text-foreground transition-colors hover:bg-accent data-[state=open]:bg-accent"
        >
          <StatusLabel status={value} />
          <ChevronDown size={12} className="shrink-0 text-subtle-foreground" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-h-80 w-44 overflow-y-auto">
        {[...statuses, null].map((s) => (
          <DropdownMenuItem key={s?.id ?? "none"} onSelect={() => s?.id !== value?.id && onChange(s)}>
            <StatusLabel status={s} />
            {(s?.id ?? null) === (value?.id ?? null) && <Check size={13} className="ml-auto" />}
          </DropdownMenuItem>
        ))}
        {onManage && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={onManage}>
              <Settings2 size={14} /> {tr("Edit statuses…")}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
