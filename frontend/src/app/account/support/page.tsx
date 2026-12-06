"use client";

import Pagination from "@/components/common/Pagination";
import { usePaged } from "@/lib/usePaged";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { LifeBuoy, Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import EmptyState from "@/components/common/EmptyState";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, formatDateTime } from "@/components/common/Panel";
import { CATEGORY_LABEL, STATUS_FOR_CUSTOMER, type TicketSummary } from "@/features/support/types";
import { api, errorMessage } from "@/lib/api";

const field = "w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

export default function SupportPage() {
  const router = useRouter();
  const list = usePaged<TicketSummary>("/support/tickets", {});
  const { error, loading, reload } = list;
  const [writing, setWriting] = useState(false);
  const [subject, setSubject] = useState("");
  const [category, setCategory] = useState("technical");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await api<{ ticket: TicketSummary }>("/support/tickets", {
        method: "POST",
        body: { subject: subject.trim(), category, body: body.trim() },
        noWorkspace: true,
      });
      toast.success(`Ticket #${r.ticket.number} sent. We'll answer here.`);
      router.push(`/account/support/${r.ticket.id}`);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy(false);
    }
  };

  if (loading) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  const tickets = list.items;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Support"
        description="Ask us anything about DiceLogin. We usually answer within one business day."
        actions={
          !writing && (
            <button onClick={() => setWriting(true)} className="btn-primary">
              New ticket
            </button>
          )
        }
      />

      {writing && (
        <Panel title="New ticket" description="Don't include passwords or cookies — we'll never ask for them.">
          <form onSubmit={create} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
              <label className="space-y-1.5">
                <span className="text-sm font-medium text-foreground">Subject</span>
                <input value={subject} onChange={(e) => setSubject(e.target.value)} required minLength={3} maxLength={150} className={`${field} h-9`} autoFocus />
              </label>
              <label className="space-y-1.5">
                <span className="text-sm font-medium text-foreground">Topic</span>
                <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} h-9`}>
                  {Object.entries(CATEGORY_LABEL).map(([v, l]) => (
                    <option key={v} value={v}>
                      {l}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-foreground">What happened?</span>
              <textarea
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                minLength={2}
                maxLength={10000}
                rows={6}
                placeholder="What you did, what you expected, and what you saw. Include the profile name if it's about one."
                className={`${field} py-2`}
              />
            </label>
            <div className="flex gap-2">
              <button type="submit" disabled={busy || subject.trim().length < 3 || body.trim().length < 2} className="btn-primary disabled:opacity-60">
                {busy && <Loader2 size={14} className="animate-spin" />} Send
              </button>
              <button type="button" onClick={() => setWriting(false)} className="btn-ghost">
                Cancel
              </button>
            </div>
          </form>
        </Panel>
      )}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        {tickets.length === 0 ? (
          <EmptyState icon={LifeBuoy} title="No tickets yet" description="If something isn't working, open a ticket and we'll help." />
        ) : (
          <ul className="divide-y divide-border">
            {tickets.map((t) => (
              <li key={t.id}>
                <Link href={`/account/support/${t.id}`} className="flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-accent/50">
                  <span className="font-mono text-xs text-muted-foreground">#{t.number}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">{t.subject}</span>
                    <span className="text-xs text-muted-foreground">
                      {CATEGORY_LABEL[t.category] ?? t.category} · updated {formatDateTime(t.lastMessageAt)}
                    </span>
                  </span>
                  <Pill tone={STATUS_FOR_CUSTOMER[t.status].tone}>{STATUS_FOR_CUSTOMER[t.status].label}</Pill>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <Pagination {...list.pager} />
      </div>
    </div>
  );
}
