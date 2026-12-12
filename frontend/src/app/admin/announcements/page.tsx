"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Megaphone, Pencil, Trash2 } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import NoAccess from "@/components/common/RoleGate";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, formatDateTime } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import Pagination from "@/components/common/Pagination";
import { useClientPage } from "@/lib/useClientPage";

type Announcement = {
  id: string;
  title: string;
  body: string;
  level: "info" | "warning" | "critical";
  audience: "all" | "desktop" | "web";
  startsAt: string;
  endsAt: string | null;
  active: boolean;
  createdBy: string;
};

const field = "w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
const AUDIENCE = { all: "App and website", desktop: "Desktop app", web: "Website account" } as const;
const LEVEL_TONE = { info: "info", warning: "warning", critical: "danger" } as const;

type Draft = { title: string; body: string; level: string; audience: string; endsAt: string };
const EMPTY: Draft = { title: "", body: "", level: "info", audience: "all", endsAt: "" };

/** ISO time → the value a datetime-local field shows (local time, no seconds) */
const toLocalInput = (iso: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

/** The announcement's fields — for a new one, and in the edit dialog */
function AnnouncementForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
}: {
  initial: Draft;
  submitLabel: string;
  onSubmit: (d: Draft) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [d, setD] = useState(initial);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof Draft, v: string) => setD((x) => ({ ...x, [k]: v }));
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        const ok = await onSubmit(d);
        setBusy(false);
        if (ok && !onCancel) setD(EMPTY);
      }}
      className="space-y-3"
    >
      <input value={d.title} onChange={(e) => set("title", e.target.value)} required minLength={3} maxLength={120} placeholder="Title" aria-label="Title" className={`${field} h-9`} />
      <textarea
        value={d.body}
        onChange={(e) => set("body", e.target.value)}
        required
        minLength={3}
        maxLength={2000}
        rows={3}
        placeholder="Message"
        aria-label="Message"
        className={`${field} py-2`}
      />
      <div className="flex flex-wrap items-end gap-3">
        <label className="space-y-1">
          <span className="block text-xs font-medium text-muted-foreground">Type</span>
          <select value={d.level} onChange={(e) => set("level", e.target.value)} className={`${field} h-9`}>
            <option value="info">Info</option>
            <option value="warning">Warning</option>
            <option value="critical">Critical</option>
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium text-muted-foreground">Show in</span>
          <select value={d.audience} onChange={(e) => set("audience", e.target.value)} className={`${field} h-9`}>
            {Object.entries(AUDIENCE).map(([v, l]) => (
              <option key={v} value={v}>
                {l}
              </option>
            ))}
          </select>
        </label>
        <label className="space-y-1">
          <span className="block text-xs font-medium text-muted-foreground">Until (optional)</span>
          <input type="datetime-local" value={d.endsAt} onChange={(e) => set("endsAt", e.target.value)} className={`${field} h-9`} />
        </label>
        <span className="flex-1" />
        {onCancel && (
          <button type="button" onClick={onCancel} className="btn-secondary">
            Cancel
          </button>
        )}
        <button type="submit" disabled={busy || d.title.trim().length < 3 || d.body.trim().length < 3} className="btn-primary disabled:opacity-60">
          {busy && <Loader2 size={14} className="animate-spin" />} {submitLabel}
        </button>
      </div>
    </form>
  );
}

const toBody = (d: Draft) => ({
  title: d.title.trim(),
  body: d.body.trim(),
  level: d.level,
  audience: d.audience,
  endsAt: d.endsAt ? new Date(d.endsAt).toISOString() : null,
});

export default function AdminAnnouncementsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "announcements");
  const { data, error, loading, reload } = useApiData<{ announcements: Announcement[] }>(allowed ? "/admin/system/announcements" : null);
  const [editing, setEditing] = useState<Announcement | null>(null);
  const [deleting, setDeleting] = useState<Announcement | null>(null);
  const [busy, setBusy] = useState(false);
  const [now] = useState(() => Date.now());
  const { pageItems, pager } = useClientPage(data?.announcements ?? [], "admin-announcements");

  if (!allowed) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;

  const call = async (fn: () => Promise<unknown>, done: string) => {
    try {
      await fn();
      toast.success(done);
      await reload();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    }
  };

  const list = data?.announcements ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements" description="A banner in the desktop app and/or the account pages. Critical ones can't be dismissed." />

      <Panel title="New announcement">
        <AnnouncementForm
          initial={EMPTY}
          submitLabel="Publish"
          onSubmit={(d) => call(() => api("/admin/system/announcements", { method: "POST", noWorkspace: true, body: toBody(d) }), "Announcement published.")}
        />
      </Panel>

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {list.length === 0 ? (
          <EmptyState icon={Megaphone} title="No announcements" />
        ) : (
          <ul className="divide-y divide-border">
            {pageItems.map((a) => {
              const ended = !!a.endsAt && new Date(a.endsAt).getTime() < now;
              return (
                <li key={a.id} className="flex flex-wrap items-start gap-3 px-5 py-4">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">{a.title}</span>
                      <Pill tone={LEVEL_TONE[a.level]}>{a.level}</Pill>
                      <Pill>{AUDIENCE[a.audience]}</Pill>
                      {!a.active ? <Pill>Off</Pill> : ended ? <Pill>Ended</Pill> : <Pill tone="success">Live</Pill>}
                    </div>
                    <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{a.body}</p>
                    <p className="mt-1 text-xs text-subtle-foreground">
                      {formatDateTime(a.startsAt)}
                      {a.endsAt ? ` → ${formatDateTime(a.endsAt)}` : ""} · {a.createdBy}
                    </p>
                  </div>
                  <button onClick={() => setEditing(a)} className="btn-ghost h-8 px-2">
                    <Pencil size={14} /> Edit
                  </button>
                  <button
                    onClick={() =>
                      void call(
                        () => api(`/admin/system/announcements/${a.id}`, { method: "PATCH", body: { active: !a.active }, noWorkspace: true }),
                        a.active ? "Turned off." : "Turned on.",
                      )
                    }
                    className="btn-ghost h-8 px-2"
                  >
                    {a.active ? "Turn off" : "Turn on"}
                  </button>
                  <button aria-label={`Delete ${a.title}`} onClick={() => setDeleting(a)} className="btn-ghost h-8 px-2 hover:text-destructive">
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination {...pager} />
      </div>

      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Edit announcement</DialogTitle>
            <DialogDescription>People see the new text the next time the app or the account pages load announcements.</DialogDescription>
          </DialogHeader>
          {editing && (
            <AnnouncementForm
              key={editing.id}
              initial={{ title: editing.title, body: editing.body, level: editing.level, audience: editing.audience, endsAt: toLocalInput(editing.endsAt) }}
              submitLabel="Save"
              onCancel={() => setEditing(null)}
              onSubmit={async (d) => {
                const ok = await call(
                  () => api(`/admin/system/announcements/${editing.id}`, { method: "PATCH", noWorkspace: true, body: toBody(d) }),
                  "Announcement saved.",
                );
                if (ok) setEditing(null);
                return ok;
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={`Delete “${deleting?.title ?? ""}”?`}
        description="It disappears from the app and the website. To only hide it for now, turn it off instead."
        confirmLabel="Delete announcement"
        busy={busy}
        onConfirm={async () => {
          if (!deleting) return;
          setBusy(true);
          const ok = await call(() => api(`/admin/system/announcements/${deleting.id}`, { method: "DELETE", noWorkspace: true }), "Deleted.");
          setBusy(false);
          if (ok) setDeleting(null);
        }}
      />
    </div>
  );
}
