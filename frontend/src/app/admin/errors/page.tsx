"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Bug, ChevronDown, ChevronRight, Search, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { api, errorMessage } from "@/lib/api";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, Stat, formatDateTime } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import Pagination from "@/components/common/Pagination";

type ClientError = {
  id: string;
  kind: "launch" | "crash";
  message: string;
  details: Record<string, unknown> | null;
  appVersion: string;
  os: string;
  userEmail: string | null;
  createdAt: string;
};

type Data = {
  items: ClientError[];
  total: number;
  page: number;
  pages: number;
  perPage: number;
  lastWeek: Partial<Record<"launch" | "crash", number>>;
  byVersion: { appVersion: string; count: number }[];
  /** every customer's failed opens, last 7 days (from the launch log) */
  launchErrors?: { error: string; count: number }[];
};

const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

/** Error reports sent by the desktop app (people who turned "Send error reports" on) */
export default function AdminErrorsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "errors");
  const [kind, setKind] = useState("");
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(50);
  const params = new URLSearchParams({ ...(kind ? { kind } : {}), ...(query ? { q: query } : {}), page: String(page), perPage: String(perPage) }).toString();
  const { data, error, loading, reload } = useApiData<Data>(allowed ? `/admin/errors${params ? `?${params}` : ""}` : null);
  // support can read the reports; admins tidy them up
  const canDelete = user?.role === "SUPER_ADMIN" || user?.role === "ADMIN";
  const [deleting, setDeleting] = useState<ClientError | "shown" | null>(null);
  const [busy, setBusy] = useState(false);
  const filterQuery = new URLSearchParams({ ...(kind ? { kind } : {}), ...(query ? { q: query } : {}) }).toString();

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      if (deleting === "shown") {
        const res = await api<{ deleted: number }>(`/admin/errors${filterQuery ? `?${filterQuery}` : ""}`, { method: "DELETE", noWorkspace: true });
        toast.success(`${res.deleted.toLocaleString()} report${res.deleted === 1 ? "" : "s"} deleted.`);
        setPage(1);
      } else {
        await api(`/admin/errors/${deleting.id}`, { method: "DELETE", noWorkspace: true });
        toast.success("Report deleted.");
      }
      setDeleting(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (!allowed) return <NoAccess />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="App errors"
        description="Profiles that failed to open and app crashes, from people who allow error reports. Kept 90 days."
        actions={
          canDelete &&
          !!data?.total && (
            <button onClick={() => setDeleting("shown")} className="btn-secondary text-destructive">
              <Trash2 size={14} /> {kind || query ? `Delete these ${data.total.toLocaleString()}` : `Delete all ${data.total.toLocaleString()}`}
            </button>
          )
        }
      />

      {data && (
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Failed opens" value={data.lastWeek.launch ?? 0} hint="Last 7 days" />
          <Stat label="Crashes" value={data.lastWeek.crash ?? 0} hint="Last 7 days" />
          <Stat
            label="Most reports from"
            value={data.byVersion[0] ? `v${data.byVersion[0].appVersion}` : "—"}
            hint={data.byVersion[0] ? `${data.byVersion[0].count} reports in 7 days` : undefined}
          />
        </div>
      )}

      {!!data?.launchErrors?.length && (
        <Panel title="Most common reasons profiles didn't open" description="All customers, last 7 days" bodyClassName="p-0">
          <ul className="divide-y divide-border">
            {data.launchErrors.map((l) => (
              <li key={l.error} className="flex items-start gap-3 px-5 py-2.5 text-sm">
                <span className="min-w-0 flex-1 break-words text-foreground">{l.error}</span>
                <span className="tabular-nums text-muted-foreground">{l.count}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          setQuery(q.trim());
          setPage(1);
        }}
        className="flex flex-wrap gap-2"
      >
        <select aria-label="Kind" value={kind} onChange={(e) => {
            setKind(e.target.value);
            setPage(1);
          }} className={selectCls}>
          <option value="">All errors</option>
          <option value="launch">Failed opens</option>
          <option value="crash">Crashes</option>
        </select>
        <div className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-md border border-input bg-card px-2.5">
          <Search size={14} className="text-subtle-foreground" />
          <input
            aria-label="Search messages"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search messages"
            className="h-full flex-1 bg-transparent text-sm outline-none"
          />
        </div>
      </form>

      {error ? (
        <ErrorNote message={error} onRetry={reload} />
      ) : loading && !data ? (
        <Loading />
      ) : !data?.items.length ? (
        <EmptyState icon={Bug} title="No error reports" description="Nothing matches, or nobody has sent a report yet." />
      ) : (
        <Panel bodyClassName="p-0">
          <ul className="divide-y divide-border">
            {data.items.map((e) => (
              <li key={e.id}>
                <div className="flex items-start hover:bg-accent/60">
                  <button
                    onClick={() => setOpen(open === e.id ? null : e.id)}
                    className="flex min-w-0 flex-1 items-start gap-3 px-5 py-3 text-left text-sm"
                    aria-expanded={open === e.id}
                  >
                    {open === e.id ? <ChevronDown size={15} className="mt-0.5 shrink-0" /> : <ChevronRight size={15} className="mt-0.5 shrink-0" />}
                    <span className="min-w-0 flex-1">
                      <span className="flex flex-wrap items-center gap-2">
                        <Pill tone={e.kind === "crash" ? "danger" : "warning"}>{e.kind === "crash" ? "Crash" : "Failed open"}</Pill>
                        <span className="truncate text-foreground">{e.message}</span>
                      </span>
                      <span className="mt-1 block text-xs text-muted-foreground">
                        {formatDateTime(e.createdAt)} · {e.appVersion ? `v${e.appVersion}` : "unknown version"} · {e.os || "unknown OS"}
                        {e.userEmail ? ` · ${e.userEmail}` : ""}
                      </span>
                    </span>
                  </button>
                  {canDelete && (
                    <button
                      aria-label="Delete this report"
                      onClick={() => setDeleting(e)}
                      className="m-2 inline-flex size-8 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive"
                    >
                      <Trash2 size={14} />
                    </button>
                  )}
                </div>
                {open === e.id && (
                  <pre className="mx-5 mb-3 overflow-x-auto whitespace-pre-wrap rounded-md bg-muted p-3 font-mono text-xs text-foreground">
                    {e.message}
                    {e.details && Object.keys(e.details).length ? `\n\n${JSON.stringify(e.details, null, 2)}` : ""}
                  </pre>
                )}
              </li>
            ))}
          </ul>
          <Pagination
            page={data.page}
            pages={data.pages}
            total={data.total}
            perPage={data.perPage}
            busy={loading}
            onPage={(p) => {
              setPage(p);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            onPerPage={(n) => {
              setPerPage(n);
              setPage(1);
            }}
          />
        </Panel>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={deleting === "shown" ? `Delete ${data?.total.toLocaleString() ?? ""} reports?` : "Delete this report?"}
        description={
          deleting === "shown"
            ? kind || query
              ? "Every report matching the filter above is deleted, on all pages — not only this one."
              : "Every error report is deleted. New ones keep coming in as people send them."
            : "Delete it once the problem is fixed or it isn't useful. Other reports stay."
        }
        confirmLabel="Delete"
        busy={busy}
        onConfirm={() => void remove()}
      />
    </div>
  );
}
