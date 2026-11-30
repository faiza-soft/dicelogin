"use client";

import Link from "next/link";
import { useState } from "react";
import toast from "react-hot-toast";
import { Flag, Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { usePaged } from "@/features/admin/usePaged";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";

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

function ReportRow({ r, onSaved }: { r: Report; onSaved: () => void }) {
  const [status, setStatus] = useState(r.status);
  const [resolution, setResolution] = useState(r.resolution);
  const [busy, setBusy] = useState(false);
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
          from {r.reporterEmail} · {formatDateTime(r.createdAt)}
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
        {r.handledBy && <span className="text-xs text-muted-foreground">by {r.handledBy}</span>}
      </div>
    </li>
  );
}

export default function AdminAbusePage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "abuse");
  const [status, setStatus] = useState("new");
  const list = usePaged<Report>(allowed ? "/admin/system/abuse" : "/admin/me", { status });

  if (!allowed) return <NoAccess />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Abuse reports"
        description="Reports sent from the website. Suspend accounts from the user page when the report is confirmed."
        actions={
          <select aria-label="Status" value={status} onChange={(e) => setStatus(e.target.value)} className={selectCls}>
            <option value="new">New</option>
            <option value="investigating">Investigating</option>
            <option value="resolved">Resolved</option>
            <option value="dismissed">Dismissed</option>
            <option value="">All</option>
          </select>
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
              <ReportRow key={`${r.id}-${r.status}-${r.resolution}`} r={r} onSaved={list.reload} />
            ))}
          </ul>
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
