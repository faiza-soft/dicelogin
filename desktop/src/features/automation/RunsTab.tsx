"use client";

import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { ChevronDown, ChevronRight, CircleCheck, CircleDashed, CircleSlash, CircleX, Clock, FolderOpen, Loader2, Play } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import EmptyState from "@/components/common/EmptyState";
import { btn } from "@/components/common/buttons";
import { cancelRun, getRun, listRuns, type RunDetail, type RunPage, type RunSummary, type TaskStatus } from "@/services/automation.service";
import Pagination, { PER_PAGE_OPTIONS } from "@/components/common/Pagination";
import { tr, trn } from "@/i18n/t";

const KIND: Record<string, string> = { open: tr("Open"), close: tr("Close"), flow: tr("Flow"), script: tr("Script"), cookies: tr("Cookie Robot") };
const SOURCE: Record<string, string> = { app: "", api: tr("via API"), schedule: tr("scheduled") };

export const StatusIcon = ({ status }: { status: TaskStatus }) =>
  status === "done" ? (
    <CircleCheck size={14} className="text-success" />
  ) : status === "failed" ? (
    <CircleX size={14} className="text-destructive" />
  ) : status === "running" ? (
    <Loader2 size={14} className="animate-spin text-primary" />
  ) : status === "missed" ? (
    <Clock size={14} className="text-warning" />
  ) : status === "cancelled" ? (
    <CircleSlash size={14} className="text-muted-foreground" />
  ) : (
    <CircleDashed size={14} className="text-muted-foreground" />
  );

const progress = (r: RunSummary) => {
  const c = r.counts;
  const parts = [
    c.done && `${c.done} done`,
    c.failed && `${c.failed} failed`,
    c.running && `${c.running} running`,
    c.queued && `${c.queued} waiting`,
    c.missed && `${c.missed} missed`,
    c.cancelled && `${c.cancelled} cancelled`,
  ].filter(Boolean);
  return parts.join(" · ");
};

export default function RunsTab({ workerOn }: { workerOn: boolean }) {
  const [data, setData] = useState<RunPage | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(() => {
    const n = Number(localStorage.getItem("dicelogin-per-page:runs"));
    return (PER_PAGE_OPTIONS as readonly number[]).includes(n) ? n : 20;
  });

  const load = useCallback(async () => {
    try {
      setData(await listRuns(page, perPage));
    } catch {
      setData((d) => d ?? { items: [], total: 0, page: 1, perPage, pages: 1 });
    }
  }, [page, perPage]);
  const runs = data?.items ?? null;
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const t = setInterval(() => void load(), 5000);
    return () => clearInterval(t);
  }, [load]);

  if (!runs) return <Loader2 size={18} className="mx-auto my-10 animate-spin text-muted-foreground" />;

  return (
    <div className="space-y-3">
      {!workerOn && (
        <p className="rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm text-foreground">
          {tr("This computer doesn't run tasks. Turn on")} <strong>{tr("Run tasks on this computer")}</strong> {tr("above, or tasks wait for another computer of the team.")}
        </p>
      )}
      {!runs.length ? (
        <EmptyState icon={Play} title={tr("Nothing has run yet")} description={tr("Select profiles on the Profiles page and choose Run, or add a schedule.")} />
      ) : (
        <div className="overflow-hidden rounded-lg border border-border bg-card">
          <ul className="divide-y divide-border">
          {runs.map((r) => (
            <li key={r.id}>
              <button onClick={() => setOpen(r.id)} className="flex w-full items-center gap-3 px-4 py-3 text-left text-sm hover:bg-accent/60">
                {r.finished ? (
                  r.counts.failed || r.counts.missed ? <CircleX size={15} className="text-destructive" /> : <CircleCheck size={15} className="text-success" />
                ) : (
                  <Loader2 size={15} className="animate-spin text-primary" />
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-foreground">
                    {r.name || trn(r.total, "{value} on {n} profile", "{value} on {n} profiles", { value: KIND[r.kind] })}
                    {SOURCE[r.source] && <span className="ml-2 text-xs font-normal text-muted-foreground">{SOURCE[r.source]}</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {KIND[r.kind]} · {progress(r)} · {new Date(r.createdAt).toLocaleString()}
                  </p>
                </div>
                <ChevronRight size={15} className="text-subtle-foreground" />
              </button>
            </li>
          ))}
          </ul>
          {data && (
            <Pagination
              page={data.page}
              pages={data.pages}
              total={data.total}
              perPage={perPage}
              onPage={setPage}
              onPerPage={(n) => {
                localStorage.setItem("dicelogin-per-page:runs", String(n));
                setPerPage(n);
                setPage(1);
              }}
            />
          )}
        </div>
      )}
      {open && <RunDialog id={open} onClose={() => setOpen(null)} onChanged={load} />}
    </div>
  );
}

function RunDialog({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [run, setRun] = useState<RunDetail | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setRun(await getRun(id));
    } catch {
      /* keep what we have */
    }
  }, [id]);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
    const t = setInterval(() => void load(), 4000);
    return () => clearInterval(t);
  }, [load]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{run?.name || tr("Run")}</DialogTitle>
          <DialogDescription>{run ? tr("{value} · {progress} · started by {createdBy}", { value: KIND[run.kind], progress: progress(run), createdBy: run.createdBy }) : tr("Loading…")}</DialogDescription>
        </DialogHeader>
        <div className="flex flex-wrap gap-2">
          {run && !run.finished && (
            <button
              className={btn.secondary}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  const r = await cancelRun(id);
                  toast.success(r.cancelled ? tr("{cancelled} not started — cancelled; running ones stop soon", { cancelled: r.cancelled }) : tr("Running ones stop soon"));
                  await load();
                  onChanged();
                } finally {
                  setBusy(false);
                }
              }}
            >
              <CircleSlash size={14} /> {tr("Cancel the rest")}
            </button>
          )}
          {run?.kind === "flow" && (
            <button className={btn.ghost} onClick={() => void window.dicelogin?.tasks?.openScreenshotsFolder()}>
              <FolderOpen size={14} /> {tr("Screenshots on this computer")}
            </button>
          )}
        </div>
        {!run ? (
          <Loader2 size={18} className="mx-auto my-8 animate-spin text-muted-foreground" />
        ) : (
          <ul className="divide-y divide-border rounded-md border border-border">
            {run.tasks.map((t) => (
              <li key={t.id} className="text-sm">
                <button className="flex w-full items-start gap-2.5 px-3 py-2.5 text-left hover:bg-accent/60" onClick={() => setExpanded(expanded === t.id ? null : t.id)}>
                  <span className="mt-0.5">
                    <StatusIcon status={t.status} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="font-medium text-foreground">{t.profileName || t.profileId}</span>
                    {t.deviceName && <span className="ml-2 text-xs text-muted-foreground">{tr("on {device}", { device: t.deviceName })}</span>}
                    {t.error && <span className="mt-0.5 block break-words text-xs text-destructive">{t.error}</span>}
                    {t.result && Object.keys(t.result).length > 0 && (
                      <span className="mt-0.5 block break-words font-mono text-xs text-muted-foreground">
                        {Object.entries(t.result)
                          .map(([k, v]) => `${k}: ${String(v)}`)
                          .join(" · ")}
                      </span>
                    )}
                  </span>
                  {t.log && (expanded === t.id ? <ChevronDown size={14} className="mt-0.5" /> : <ChevronRight size={14} className="mt-0.5" />)}
                </button>
                {expanded === t.id && t.log && (
                  <pre className="mx-3 mb-2.5 max-h-64 overflow-auto whitespace-pre-wrap rounded bg-muted p-2.5 font-mono text-[11px] text-foreground">{t.log}</pre>
                )}
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
