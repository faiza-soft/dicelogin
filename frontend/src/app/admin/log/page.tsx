"use client";

import Link from "next/link";
import { History, Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { usePaged } from "@/features/admin/usePaged";
import { useAuth } from "@/provider/authProvider";
import { canOpen } from "@/lib/roles";

type Row = {
  id: string;
  actorEmail: string;
  action: string;
  targetType: string;
  targetId: string | null;
  targetLabel: string;
  details: Record<string, unknown> | null;
  ip: string | null;
  createdAt: string;
};

const ACTIONS: Record<string, string> = {
  "user.suspend": "Suspended",
  "user.unsuspend": "Lifted suspension of",
  "user.sign-out": "Signed out everywhere",
  "user.reset-2fa": "Reset 2FA of",
  "user.verify": "Verified",
  "staff.add": "Gave a staff role to",
  "staff.role": "Changed the staff role of",
  "staff.remove": "Removed the staff role of",
};

const detailText = (d: Record<string, unknown> | null) => {
  if (!d) return "";
  if (typeof d.reason === "string") return `“${d.reason}”`;
  if (d.from && d.to) return `${String(d.from)} → ${String(d.to)}`;
  return "";
};

export default function AdminLogPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "log");
  const list = usePaged<Row>(allowed ? "/admin/log" : "/admin/me", {});

  if (!allowed) return <NoAccess text="Only super admins and admins can see the admin log." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin log"
        description={user?.role === "SUPER_ADMIN" ? "Every action taken by DiceLogin staff." : "Actions you have taken in the admin area."}
      />
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={History} title="No staff actions yet" />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">When</th>
                  <th className="px-4 py-2.5 font-medium">Staff</th>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                  <th className="px-4 py-2.5 font-medium">IP</th>
                </tr>
              </thead>
              <tbody>
                {list.items.map((r) => (
                  <tr key={r.id} className="border-t border-border">
                    <td className="whitespace-nowrap px-4 py-3 text-muted-foreground">{formatDateTime(r.createdAt)}</td>
                    <td className="px-4 py-3 text-foreground">{r.actorEmail}</td>
                    <td className="px-4 py-3">
                      <span className="text-foreground">{ACTIONS[r.action] ?? r.action} </span>
                      {r.targetId ? (
                        <Link href={`/admin/users/${r.targetId}`} className="font-medium text-foreground hover:text-primary">
                          {r.targetLabel}
                        </Link>
                      ) : (
                        <span className="font-medium">{r.targetLabel}</span>
                      )}
                      {detailText(r.details) && <span className="text-muted-foreground"> · {detailText(r.details)}</span>}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{r.ip ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {list.hasMore && (
        <div className="flex justify-center">
          <button onClick={() => void list.loadMore()} disabled={list.more} className="btn-secondary">
            {list.more && <Loader2 size={14} className="animate-spin" />} Load more
          </button>
        </div>
      )}
    </div>
  );
}
