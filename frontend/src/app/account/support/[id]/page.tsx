"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, Loader2 } from "lucide-react";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading } from "@/components/common/Panel";
import Thread from "@/features/support/Thread";
import { CATEGORY_LABEL, STATUS_FOR_CUSTOMER, type TicketMessage, type TicketSummary } from "@/features/support/types";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

export default function TicketPage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApiData<{ ticket: TicketSummary & { messages: TicketMessage[] } }>(`/support/tickets/${id}`);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Ticket not found."} onRetry={reload} />;
  const t = data.ticket;

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api(`/support/tickets/${id}/reply`, { method: "POST", body: { body: reply.trim() }, noWorkspace: true });
      setReply("");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    try {
      await api(`/support/tickets/${id}/close`, { method: "POST", noWorkspace: true });
      toast.success("Ticket closed. Reply any time to open it again.");
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <Link href="/account/support" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
        <ArrowLeft size={14} /> Support
      </Link>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-xs text-muted-foreground">
            #{t.number} · {CATEGORY_LABEL[t.category] ?? t.category}
          </p>
          <h1 className="mt-1 text-xl font-semibold text-foreground">{t.subject}</h1>
        </div>
        <Pill tone={STATUS_FOR_CUSTOMER[t.status].tone}>{STATUS_FOR_CUSTOMER[t.status].label}</Pill>
      </div>

      <Thread messages={t.messages} />

      <form onSubmit={send} className="space-y-3 rounded-lg border border-border bg-card p-4">
        <textarea
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          rows={4}
          maxLength={10000}
          placeholder={t.status === "closed" ? "Write to open this ticket again" : "Write a reply"}
          className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
        />
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={busy || reply.trim().length < 2} className="btn-primary disabled:opacity-60">
            {busy && <Loader2 size={14} className="animate-spin" />} Send reply
          </button>
          {t.status !== "closed" && (
            <button type="button" onClick={close} className="btn-ghost">
              Mark as solved
            </button>
          )}
        </div>
      </form>
    </div>
  );
}
