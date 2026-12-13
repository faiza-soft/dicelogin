"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { Ban, Flag, Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { usePaged } from "@/lib/usePaged";
import Pagination from "@/components/common/Pagination";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { FilterSelect } from "@/features/admin/ui/ListToolbar";
import { useUrlFilters } from "@/features/admin/ui/useUrlFilters";
import { BlockDialog, runUserAction } from "@/features/admin/UserActions";

type Report = {
  id: string;
  reporterEmail: string;
  targetEmail: string | null;
  targetUserId: string | null;
  category: string;
  details: string;
  status: "new" | "investigating" | "resolved" | "dismissed";
  resolution: string;
  handledBy: string;
  createdAt: string;
};

const STATUS = {
  new: { label: "New", tone: "danger" },
  investigating: { label: "Investigating", tone: "warning" },
  resolved: { label: "Resolved", tone: "success" },
  dismissed: { label: "Dismissed", tone: "neutral" },
} as const;
const CATEGORY: Record<string, string> = { fraud: "Fraud", spam: "Spam", "account-takeover": "Account takeover", other: "Other" };
const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

/** short enough to say out loud, long enough to find in the admin log */
const reportNo = (id: string) => `#${id.slice(-6)}`;

function ReportRow({ r, canBlock, onSaved }: { r: Report; canBlock: boolean; onSaved: () => void }) {
  const [status, setStatus] = useState(r.status);
  const [resolution, setResolution] = useState(r.resolution);
  const [busy, setBusy] = useState(false);
  const [blocking, setBlocking] = useState(false);
  const open = r.status === "new" || r.status === "investigating";

  // blocking resolves the report on the server and links it in the admin log
  const block = async (reason: string, until: string | null) => {
    if (!r.targetUserId) return;
    setBusy(true);
    try {
      await runUserAction(r.targetUserId, "block", { reason, until, abuseReportId: r.id });
      toast.success(`${r.targetEmail} is blocked and the report is resolved.`);
      setBlocking(false);
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  const changed = status !== r.status || resolution !== r.resolution;

  const save = async () => {
    setBusy(true);
    try {
      await api(`/admin/system/abuse/${r.id}`, { method: "PATCH", body: { status, resolution: resolution.trim() }, noWorkspace: true });
      toast.success("Saved.");
      onSaved();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <li className="space-y-3 px-5 py-4">
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone={STATUS[r.status].tone}>{STATUS[r.status].label}</Pill>
        <span className="text-sm font-medium text-foreground">{CATEGORY[r.category] ?? r.category}</span>
        <span className="text-xs text-muted-foreground">
          {reportNo(r.id)} · from {r.reporterEmail} · {formatDateTime(r.createdAt)}
        </span>
      </div>
      {r.targetEmail && (
        <p className="text-sm text-foreground">
          About:{" "}
          {r.targetUserId ? (
            <Link href={`/admin/users/${r.targetUserId}`} className="font-medium text-primary hover:underline">
              {r.targetEmail}
            </Link>
          ) : (
            <span>{r.targetEmail} (no account)</span>
          )}
        </p>
      )}
      <p className="whitespace-pre-wrap rounded-md bg-muted/60 p-3 text-sm text-foreground">{r.details}</p>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value as Report["status"])} className={selectCls}>
          {Object.entries(STATUS).map(([v, s]) => (
            <option key={v} value={v}>
              {s.label}
            </option>
          ))}
        </select>
        <input
          value={resolution}
          onChange={(e) => setResolution(e.target.value)}
          maxLength={2000}
          placeholder="What was done"
          className="h-9 min-w-[240px] flex-1 rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40"
        />
        <button onClick={save} disabled={!changed || busy} className="btn-secondary disabled:opacity-60">
          {busy && <Loader2 size={14} className="animate-spin" />} Save
        </button>
        {canBlock && open && r.targetUserId && (
          <button onClick={() => setBlocking(true)} disabled={busy} className="btn-secondary text-destructive disabled:opacity-60">
            <Ban size={14} /> Block account
          </button>
        )}
        {r.handledBy && <span className="text-xs text-muted-foreground">by {r.handledBy}</span>}
      </div>
      {blocking && (
        <BlockDialog
          who={r.targetEmail ?? "this account"}
          busy={busy}
          defaultReason={`Abuse report ${reportNo(r.id)} (${CATEGORY[r.category] ?? r.category})`}
          onClose={() => setBlocking(false)}
          onBlock={(reason, until) => void block(reason, until)}
        />
      )}
    </li>
  );
}

export default function AdminAbusePage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "abuse");
  const [filters, setFilters] = useUrlFilters({ status: "new" });
  const list = usePaged<Report>(allowed ? "/admin/system/abuse" : "/admin/me", filters);
  const canBlock = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";

  if (!allowed) return <NoAccess />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abuse reports"
        description="Reports sent from the website. When a report is confirmed, block the account from here: the report is marked resolved."
        actions={
          <FilterSelect
            label="Status"
            value={filters.status}
            onChange={(status) => setFilters({ status })}
            options={[...Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label })), { value: "", label: "All" }]}
          />
        }
      />
      {list.error && <ErrorNote message={list.error} onRetry={list.reload} />}
      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.loading ? (
          <Loading />
        ) : list.items.length === 0 ? (
          <EmptyState icon={Flag} title="No reports here" />
        ) : (
          <ul className="divide-y divide-border">
            {list.items.map((r) => (
              <ReportRow key={`${r.id}-${r.status}-${r.resolution}`} r={r} canBlock={canBlock} onSaved={list.reload} />
            ))}
          </ul>
        )}
        <Pagination {...list.pager} />
      </div>
    </div>
  );
}
