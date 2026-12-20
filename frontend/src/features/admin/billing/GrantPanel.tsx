"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Infinity as InfinityIcon, Loader2 } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Loading, Panel, formatDateTime, formatDay } from "@/components/common/Panel";
import { UNLIMITED } from "@/components/common/Meter";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

const FIELDS = [
  { key: "profileLimit", label: "Profiles", unit: "" },
  { key: "memberLimit", label: "Team members", unit: "" },
  { key: "syncStorageMb", label: "Cloud storage", unit: "MB" },
  { key: "snapshotsKept", label: "Backups kept per profile", unit: "" },
  { key: "apiRpm", label: "API requests a minute", unit: "" },
] as const;
type Field = (typeof FIELDS)[number]["key"];

type Grant = { [K in Field]: number | null } & { until: string | null; reason: string; createdBy: string; updatedAt: string };

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40 disabled:opacity-50";

const show = (v: number, unit: string) => (v >= UNLIMITED ? "Unlimited" : `${v.toLocaleString()}${unit ? ` ${unit}` : ""}`);

/** Admin → a user's page: limits given by hand on top of their plan (unlimited, bigger, or free) */
export default function GrantPanel({ userId, email, canEdit }: { userId: string; email: string; canEdit: boolean }) {
  const { data, error, reload } = useApiData<{ grant: Grant | null }>(`/admin/billing/users/${userId}/grant`);
  const [editing, setEditing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [now] = useState(() => Date.now());
  const g = data?.grant ?? null;
  const ended = !!g?.until && new Date(g.until).getTime() <= now;

  const remove = async () => {
    try {
      await api(`/admin/billing/users/${userId}/grant`, { method: "DELETE", noWorkspace: true });
      toast.success("Extra limits removed.");
      void reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Panel
      title="Extra limits"
      description={
        !g ? "Given by hand on top of the plan: unlimited, bigger, or without paying" : ended ? `Ended ${formatDay(g.until)}` : g.until ? `Until ${formatDay(g.until)}` : "No end date"
      }
      actions={
        canEdit ? (
          <span className="flex gap-3">
            {g && (
              <button onClick={() => setRemoving(true)} className="text-xs font-medium text-destructive hover:underline tap">
                Remove
              </button>
            )}
            <button onClick={() => setEditing(true)} className="text-xs font-medium text-primary hover:underline tap">
              {g ? "Change" : "Give extra limits"}
            </button>
          </span>
        ) : undefined
      }
    >
      {!data ? (
        error ? <p className="text-sm text-destructive">{error}</p> : <Loading className="py-6" />
      ) : !g ? (
        <p className="text-sm text-muted-foreground">None. The account has its plan&apos;s limits.</p>
      ) : (
        <div className={ended ? "opacity-60" : ""}>
          <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
            {FIELDS.filter((f) => g[f.key] !== null).map((f) => (
              <div key={f.key}>
                <dt className="text-xs text-muted-foreground">{f.label}</dt>
                <dd className="font-medium text-foreground">{show(g[f.key]!, f.unit)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 break-words text-xs text-muted-foreground">
            “{g.reason}” · {g.createdBy || "staff"} · {formatDateTime(g.updatedAt)}
          </p>
        </div>
      )}
      {editing && <GrantDialog userId={userId} email={email} current={g} onClose={() => setEditing(false)} onSaved={() => void reload()} />}
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title="Remove the extra limits?"
        description={`${email} goes back to their plan's limits. Profiles and team members already there stay, but they can't add more above the plan.`}
        confirmLabel="Remove"
        onConfirm={() => {
          setRemoving(false);
          void remove();
        }}
      />
    </Panel>
  );
}

type Row = { on: boolean; unlimited: boolean; value: string };

function GrantDialog({ userId, email, current, onClose, onSaved }: { userId: string; email: string; current: Grant | null; onClose: () => void; onSaved: () => void }) {
  const [rows, setRows] = useState<Record<Field, Row>>(() => {
    const out = {} as Record<Field, Row>;
    for (const f of FIELDS) {
      const v = current?.[f.key] ?? null;
      out[f.key] = { on: v !== null, unlimited: v !== null && v >= UNLIMITED, value: v !== null && v < UNLIMITED ? String(v) : "" };
    }
    return out;
  });
  const [forever, setForever] = useState(!current?.until);
  const [until, setUntil] = useState(() => (current?.until ? current.until.slice(0, 10) : ""));
  const [reason, setReason] = useState(current?.reason ?? "");
  const [busy, setBusy] = useState(false);

  const set = (key: Field, patch: Partial<Row>) => setRows((r) => ({ ...r, [key]: { ...r[key], ...patch } }));
  const everything = () => {
    const out = {} as Record<Field, Row>;
    for (const f of FIELDS) out[f.key] = { on: true, unlimited: true, value: "" };
    setRows(out);
  };
  const valueOf = (r: Row) => (!r.on ? null : r.unlimited ? UNLIMITED : Math.max(0, Math.floor(Number(r.value))));
  const anyOn = FIELDS.some((f) => rows[f.key].on);
  const badNumber = FIELDS.some((f) => rows[f.key].on && !rows[f.key].unlimited && (rows[f.key].value.trim() === "" || !Number.isFinite(Number(rows[f.key].value))));
  const valid = anyOn && !badNumber && reason.trim().length >= 3 && (forever || !!until);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setBusy(true);
    try {
      await api(`/admin/billing/users/${userId}/grant`, {
        method: "PUT",
        noWorkspace: true,
        body: {
          ...Object.fromEntries(FIELDS.map((f) => [f.key, valueOf(rows[f.key])])),
          until: forever ? null : new Date(`${until}T23:59:59Z`).toISOString(),
          reason: reason.trim(),
        },
      });
      toast.success("Extra limits saved.");
      onSaved();
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
        <form onSubmit={save} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Extra limits for {email}</DialogTitle>
            <DialogDescription>
              On top of their plan, paid or Free, with no invoice. A limit counts only when it&apos;s bigger than the plan&apos;s own. Their whole team uses them.
            </DialogDescription>
          </DialogHeader>

          <button type="button" onClick={everything} className="btn-secondary h-9 w-full">
            <InfinityIcon size={15} /> Unlimited everything
          </button>

          <div className="space-y-2.5">
            {FIELDS.map((f) => {
              const r = rows[f.key];
              return (
                <div key={f.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1.5 sm:grid-cols-[11rem_1fr_auto]">
                  <label className="flex items-center gap-2 text-sm text-foreground">
                    <input type="checkbox" checked={r.on} onChange={(e) => set(f.key, { on: e.target.checked })} className="size-4" aria-label={`Give ${f.label}`} />
                    {f.label}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={r.unlimited ? "" : r.value}
                    placeholder={r.unlimited ? "Unlimited" : f.unit ? `in ${f.unit}` : "How many"}
                    disabled={!r.on || r.unlimited}
                    onChange={(e) => set(f.key, { value: e.target.value })}
                    aria-label={f.label}
                    className={`${field} col-span-2 sm:col-span-1 sm:row-start-1 sm:col-start-2`}
                  />
                  <label className="col-start-2 row-start-1 flex items-center gap-1.5 text-xs text-muted-foreground sm:col-start-3">
                    <input type="checkbox" checked={r.unlimited} disabled={!r.on} onChange={(e) => set(f.key, { unlimited: e.target.checked })} className="size-3.5" />
                    Unlimited
                  </label>
                </div>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <span className="block text-sm font-medium text-foreground">How long</span>
            <div className="grid grid-cols-2 gap-2">
              {[true, false].map((v) => (
                <button
                  key={String(v)}
                  type="button"
                  onClick={() => setForever(v)}
                  className={`h-9 rounded-md border text-sm font-medium ${forever === v ? "border-primary bg-primary/10 text-primary" : "border-border text-foreground"}`}
                >
                  {v ? "No end date" : "Until a date"}
                </button>
              ))}
            </div>
            {!forever && <input type="date" value={until} onChange={(e) => setUntil(e.target.value)} aria-label="Until" className={field} />}
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">Why (staff only)</span>
            <input value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} placeholder="Partner account" className={field} />
          </label>

          <DialogFooter>
            <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={!valid || busy} className="btn-primary">
              {busy && <Loader2 size={14} className="animate-spin" />}
              Save
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
