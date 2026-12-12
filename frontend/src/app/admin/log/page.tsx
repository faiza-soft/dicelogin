"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { History, X } from "lucide-react";
import { useApiData } from "@/lib/useApiData";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import Pagination from "@/components/common/Pagination";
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
  "user.create": "Created",
  "user.email": "Changed the email of",
  "user.delete": "Deleted",
  "user.sign-out-device": "Signed out a device of",
  "user.password-reset": "Sent a password reset to",
  "workspace.member-remove": "Removed a member from the team of",
  "workspace.invite-cancel": "Cancelled an invite to the team of",
};

/** The areas the log can be narrowed to (an action starts with one of these) */
const AREAS: { prefix: string; label: string }[] = [
  { prefix: "user.", label: "Accounts" },
  { prefix: "staff.", label: "Staff" },
  { prefix: "workspace.", label: "Workspaces" },
  { prefix: "ticket.", label: "Support tickets" },
  { prefix: "abuse.", label: "Abuse reports" },
  { prefix: "invoice.", label: "Invoices" },
  { prefix: "payment.", label: "Payments" },
  { prefix: "subscription.", label: "Subscriptions" },
  { prefix: "coupon.", label: "Coupons" },
  { prefix: "plan.", label: "Plans" },
  { prefix: "payment_method.", label: "Payment methods" },
  { prefix: "launch_promo.", label: "Launch offer" },
  { prefix: "announcement.", label: "Announcements" },
  { prefix: "release.", label: "Releases" },
  { prefix: "download.", label: "Installer files" },
  { prefix: "content.", label: "Content" },
  { prefix: "errors.", label: "App errors" },
  { prefix: "settings.", label: "Site settings" },
  { prefix: "security.", label: "Security" },
  { prefix: "maintenance.", label: "Maintenance" },
];

const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

/** Where a log line's target opens: accounts and workspaces have a page; settings, coupons and the like don't */
const targetHref = (r: Row) =>
  !r.targetId ? null : r.targetType === "workspace" ? `/admin/workspaces/${r.targetId}` : r.targetType === "user" || r.targetType === "staff" ? `/admin/users/${r.targetId}` : null;

const detailText = (d: Record<string, unknown> | null) => {
  if (!d) return "";
  if (typeof d.reason === "string") return `“${d.reason}”`;
  if (d.from && d.to) return `${String(d.from)} → ${String(d.to)}`;
  return "";
};

export default function AdminLogPageWrapper() {
  return (
    <Suspense fallback={<Loading />}>
      <AdminLogPage />
    </Suspense>
  );
}

function AdminLogPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "log");
  const isSuper = user?.role === "SUPER_ADMIN";
  const params = useSearchParams();
  const router = useRouter();
  // ?target= comes from an account's page ("Full log"): only actions on that account
  const target = params.get("target")?.slice(0, 40) ?? "";
  const [action, setAction] = useState("");
  const [actor, setActor] = useState("");
  const staff = useApiData<{ staff: { id: string; email: string }[] }>(allowed && isSuper ? "/admin/staff" : null);
  const list = usePaged<Row>(allowed ? "/admin/log" : "/admin/me", { action, actor: isSuper ? actor : "", target });
  const targetLabel = target ? (list.items.find((r) => r.targetId === target)?.targetLabel ?? "one account") : "";

  if (!allowed) return <NoAccess text="Only super admins and admins can see the admin log." />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Admin log"
        description={user?.role === "SUPER_ADMIN" ? "Every action taken by DiceLogin staff." : "Actions you have taken in the admin area."}
      />
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Area" value={action} onChange={(e) => setAction(e.target.value)} className={selectCls}>
          <option value="">Every area</option>
          {AREAS.map((a) => (
            <option key={a.prefix} value={a.prefix}>
              {a.label}
            </option>
          ))}
        </select>
        {isSuper && (
          <select aria-label="Staff member" value={actor} onChange={(e) => setActor(e.target.value)} className={selectCls}>
            <option value="">Every staff member</option>
            {(staff.data?.staff ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.email}
              </option>
            ))}
          </select>
        )}
        {target && (
          <span className="inline-flex h-9 items-center gap-2 rounded-md border border-primary/30 bg-primary-soft px-3 text-sm text-foreground">
            Actions on {targetLabel}
            <button aria-label="Show every account" onClick={() => router.replace("/admin/log")} className="text-muted-foreground hover:text-foreground">
              <X size={14} />
            </button>
          </span>
        )}
      </div>

      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={History} title={action || actor || target ? "Nothing matches" : "No staff actions yet"} />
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
                      {targetHref(r) ? (
                        <Link href={targetHref(r)!} className="font-medium text-foreground hover:text-primary tap">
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
        <Pagination {...list.pager} />
      </div>
    </div>
  );
}
