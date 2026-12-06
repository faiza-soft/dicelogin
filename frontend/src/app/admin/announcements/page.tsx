"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2, Megaphone, Trash2 } from "lucide-react";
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

export default function AdminAnnouncementsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "announcements");
  const { data, error, loading, reload } = useApiData<{ announcements: Announcement[] }>(allowed ? "/admin/system/announcements" : null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [level, setLevel] = useState("info");
  const [audience, setAudience] = useState("all");
  const [endsAt, setEndsAt] = useState("");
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
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    await call(
      () =>
        api("/admin/system/announcements", {
          method: "POST",
          noWorkspace: true,
          body: {
            title: title.trim(),
            body: body.trim(),
            level,
            audience,
            endsAt: endsAt ? new Date(endsAt).toISOString() : null,
          },
        }),
      "Announcement published.",
    );
    setTitle("");
    setBody("");
    setEndsAt("");
    setBusy(false);
  };

  const list = data?.announcements ?? [];

  return (
    <div className="space-y-6">
      <PageHeader title="Announcements" description="A banner in the desktop app and/or the account pages. Critical ones can't be dismissed." />

      <Panel title="New announcement">
        <form onSubmit={create} className="space-y-3">
          <input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} maxLength={120} placeholder="Title" className={`${field} h-9`} />
          <textarea value={body} onChange={(e) => setBody(e.target.value)} required minLength={3} maxLength={2000} rows={3} placeholder="Message" className={`${field} py-2`} />
          <div className="flex flex-wrap items-end gap-3">
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted-foreground">Type</span>
              <select value={level} onChange={(e) => setLevel(e.target.value)} className={`${field} h-9`}>
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="critical">Critical</option>
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted-foreground">Show in</span>
              <select value={audience} onChange={(e) => setAudience(e.target.value)} className={`${field} h-9`}>
                {Object.entries(AUDIENCE).map(([v, l]) => (
                  <option key={v} value={v}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="block text-xs font-medium text-muted-foreground">Until (optional)</span>
              <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={`${field} h-9`} />
            </label>
            <button type="submit" disabled={busy || title.trim().length < 3 || body.trim().length < 3} className="btn-primary disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Publish
            </button>
          </div>
        </form>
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
                  <button
                    aria-label="Delete"
                    onClick={() => void call(() => api(`/admin/system/announcements/${a.id}`, { method: "DELETE", noWorkspace: true }), "Deleted.")}
                    className="btn-ghost h-8 px-2 hover:text-destructive"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <Pagination {...pager} />
      </div>
    </div>
  );
}
