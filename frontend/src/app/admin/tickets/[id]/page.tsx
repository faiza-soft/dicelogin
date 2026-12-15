"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, Loader2 } from "lucide-react";
import Pill from "@/components/common/Badge";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, Panel, formatDay } from "@/components/common/Panel";
import Thread from "@/features/support/Thread";
import { CATEGORY_LABEL, STATUS_FOR_STAFF, type TicketMessage, type TicketSummary } from "@/features/support/types";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import { SavedRepliesMenu, fillReply } from "@/features/admin/support/SavedReplies";

type Ticket = TicketSummary & {
  user: { id: string; email: string; createdAt: string; suspendedAt: string | null };
  assignedTo: { id: string; email: string } | null;
  messages: TicketMessage[];
};

const selectCls = "h-9 w-full rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

export default function AdminTicketPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "tickets");
  const { data, error, loading, reload } = useApiData<{ ticket: Ticket }>(allowed ? `/admin/tickets/${id}` : null);
  const [body, setBody] = useState("");
  const [internal, setInternal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [staff, setStaff] = useState<{ id: string; email: string }[]>([]);
  const box = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!allowed) return;
    api<{ staff: { id: string; email: string }[] }>("/admin/tickets/staff", { noWorkspace: true })
      .then((r) => setStaff(r.staff))
      .catch(() => setStaff([]));
  }, [allowed]);

  if (!allowed) return <NoAccess text="Only super admins, admins and support can see tickets." />;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Ticket not found."} onRetry={reload} />;
  const t = data.ticket;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/admin/tickets/${id}/reply`, { method: "POST", body: { body: body.trim(), internal }, noWorkspace: true });
      setBody("");
      setInternal(false);
      toast.success(internal ? "Note added." : "Reply sent.");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const update = async (patch: Record<string, unknown>) => {
    try {
      await api(`/admin/tickets/${id}`, { method: "PATCH", body: patch, noWorkspace: true });
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  // a saved reply goes where the cursor is (or at the end), its {{name}} filled in
  const insert = (text: string) => {
    const filled = fillReply(text, { email: t.user.email, number: t.number });
    const el = box.current;
    const at = el && document.activeElement === el ? el.selectionStart : body.length;
    const before = body.slice(0, at);
    const gap = before && !before.endsWith("\n") ? "\n\n" : "";
    setBody(before + gap + filled + body.slice(at));
    requestAnimationFrame(() => el?.focus());
  };
  const assignees = t.assignedTo && !staff.some((s) => s.id === t.assignedTo!.id) ? [...staff, t.assignedTo] : staff;

  return (
    <div className="space-y-5">
      <Link href="/admin/tickets" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
        <ArrowLeft size={14} /> Tickets
      </Link>
      <div className="grid gap-6 xl:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-5">
          <div>
            <p className="font-mono text-xs text-muted-foreground">
              #{t.number} · {CATEGORY_LABEL[t.category] ?? t.category}
            </p>
            <h1 className="mt-1 text-xl font-semibold text-foreground">{t.subject}</h1>
          </div>
          <Thread messages={t.messages} staffView />
          <form onSubmit={send} className="space-y-3 rounded-lg border border-border bg-card p-4">
            <textarea
              ref={box}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={5}
              maxLength={10000}
              placeholder={internal ? "Note for staff only" : "Reply to the customer"}
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
            />
            <div className="flex flex-wrap items-center gap-3">
              <button type="submit" disabled={busy || body.trim().length < 2} className="btn-primary disabled:opacity-60">
                {busy && <Loader2 size={14} className="animate-spin" />} {internal ? "Add note" : "Send reply"}
              </button>
              <SavedRepliesMenu draft={body} onInsert={insert} />
              <label className="flex items-center gap-2 text-sm text-foreground">
                <input type="checkbox" checked={internal} onChange={(e) => setInternal(e.target.checked)} className="accent-primary" />
                Internal note
              </label>
            </div>
          </form>
        </div>

        <aside className="space-y-4">
          <Panel title="Customer">
            <Link href={`/admin/users/${t.user.id}`} className="block truncate text-sm font-medium text-foreground hover:text-primary">
              {t.user.email}
            </Link>
            <p className="mt-1 text-xs text-muted-foreground">Joined {formatDay(t.user.createdAt)}</p>
            {t.user.suspendedAt && (
              <div className="mt-2">
                <Pill tone="danger">Blocked</Pill>
              </div>
            )}
          </Panel>
          <Panel title="Ticket">
            <div className="space-y-3">
              <div>
                <Pill tone={STATUS_FOR_STAFF[t.status].tone}>{STATUS_FOR_STAFF[t.status].label}</Pill>
              </div>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Status</span>
                <select value={t.status} onChange={(e) => void update({ status: e.target.value })} className={selectCls}>
                  <option value="open">Needs reply</option>
                  <option value="pending">Waiting for customer</option>
                  <option value="closed">Closed</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Priority</span>
                <select value={t.priority} onChange={(e) => void update({ priority: e.target.value })} className={selectCls}>
                  <option value="normal">Normal</option>
                  <option value="high">High</option>
                </select>
              </label>
              <label className="block space-y-1">
                <span className="text-xs font-medium text-muted-foreground">Assigned to</span>
                <select value={t.assignedTo?.id ?? ""} onChange={(e) => void update({ assignedToId: e.target.value || null })} className={selectCls}>
                  <option value="">Nobody</option>
                  {assignees.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.id === user?.id ? `${s.email} (you)` : s.email}
                    </option>
                  ))}
                </select>
              </label>
              {user && t.assignedTo?.id !== user.id && (
                <button onClick={() => void update({ assignedToId: user.id })} className="-mt-1 text-xs font-medium text-primary hover:underline">
                  Assign to me
                </button>
              )}
            </div>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
