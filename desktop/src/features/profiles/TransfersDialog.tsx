"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { ArrowDownToLine, ArrowUpFromLine, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { STATUS_LABEL, answerTransfer, type Transfer } from "@/services/transfer.service";
import { useTransfers } from "@/store/transferStore";
import { tr, trn } from "@/i18n/t";

const errorMessage = (err: unknown, fallback: string) => (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

const statusClass: Record<Transfer["status"], string> = {
  pending: "bg-warning/15 text-warning",
  moving: "bg-primary-soft text-primary",
  done: "bg-success/15 text-success",
  declined: "bg-muted text-muted-foreground",
  cancelled: "bg-muted text-muted-foreground",
  expired: "bg-muted text-muted-foreground",
  failed: "bg-destructive/10 text-destructive",
};

const profileLine = (t: Transfer) => {
  const names = t.profiles.map((p) => `#${p.number} ${p.name || tr("Untitled profile")}`);
  return names.length <= 3 ? names.join(", ") : tr("{names} and {n} more", { names: names.slice(0, 3).join(", "), n: names.length - 3 });
};

const daysLeft = (iso: string) => {
  const d = Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000);
  return d <= 1 ? tr("ends today") : tr("{n} days left", { n: d });
};

/** Profiles → Transfers: offers to me (accept / decline) and from this workspace (cancel) */
export default function TransfersDialog({ open, onClose, onChanged }: { open: boolean; onClose: () => void; onChanged: () => void }) {
  const { incoming, outgoing, refresh, loaded } = useTransfers();
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  // while something is moving, look again every 2 seconds
  const moving = [...incoming, ...outgoing].some((t) => t.status === "moving");
  useEffect(() => {
    if (!open || !moving) return;
    const t = setInterval(() => {
      void refresh().then((lists) => {
        if (lists && ![...lists.incoming, ...lists.outgoing].some((x) => x.status === "moving")) onChanged();
      });
    }, 2000);
    return () => clearInterval(t);
  }, [open, moving, refresh, onChanged]);

  const act = async (t: Transfer, action: "accept" | "decline" | "cancel") => {
    setBusy(`${t.id}:${action}`);
    try {
      await answerTransfer(t.id, action);
      toast.success(
        action === "accept" ? tr("Accepted — the profiles are moving to your account.") : action === "decline" ? tr("Declined") : tr("Transfer cancelled"),
      );
      await refresh();
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not do that.")));
      void refresh();
    } finally {
      setBusy(null);
    }
  };

  const row = (t: Transfer, side: "in" | "out") => (
    <li key={t.id} className="space-y-2 rounded-md border border-border p-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-medium text-foreground">
            {side === "in" ? tr("From {fromEmail}", { fromEmail: t.fromEmail }) : tr("To {toEmail}", { toEmail: t.toEmail })}
            <span className="font-normal text-muted-foreground">
              {" "}
              · {trn(t.profiles.length, "{n} profile", "{n} profiles")}
              {t.withData ? tr(" with browser data") : tr(", settings only")}
            </span>
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground" title={t.profiles.map((p) => p.name).join(", ")}>
            {profileLine(t)}
          </p>
          <p className="mt-0.5 text-xs text-subtle-foreground">
            {new Date(t.createdAt).toLocaleString()}
            {side === "out" && t.createdBy && t.createdBy !== t.fromEmail ? tr(" · sent by {createdBy}", { createdBy: t.createdBy }) : ""}
            {t.status === "pending" ? ` · ${daysLeft(t.expiresAt)}` : ""}
          </p>
          {t.status === "failed" && t.error && <p className="mt-1 text-xs text-destructive">{t.error}</p>}
        </div>
        <span className={cn("shrink-0 rounded-sm px-1.5 py-0.5 text-[11px] font-medium", statusClass[t.status])}>
          {t.status === "moving" && <Loader2 size={10} className="mr-1 inline animate-spin" />}
          {STATUS_LABEL[t.status]}
        </span>
      </div>
      {t.status === "pending" && (
        <div className="flex justify-end gap-2">
          {side === "in" ? (
            <>
              <button onClick={() => act(t, "decline")} disabled={!!busy} className={btn.secondary}>
                {busy === `${t.id}:decline` && <Loader2 size={14} className="animate-spin" />} {tr("Decline")}
              </button>
              <button onClick={() => act(t, "accept")} disabled={!!busy} className={btn.primary}>
                {busy === `${t.id}:accept` && <Loader2 size={14} className="animate-spin" />} {tr("Accept")}
              </button>
            </>
          ) : (
            <button onClick={() => act(t, "cancel")} disabled={!!busy} className={btn.secondary}>
              {busy === `${t.id}:cancel` && <Loader2 size={14} className="animate-spin" />} {tr("Cancel transfer")}
            </button>
          )}
        </div>
      )}
    </li>
  );

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{tr("Profile transfers")}</DialogTitle>
          <DialogDescription>
            {tr("Profiles moving between DiceLogin accounts. Accepted profiles join your own workspace with the next free numbers; their group and PIN stay behind.")}
          </DialogDescription>
        </DialogHeader>
        {!loaded ? (
          <div className="flex justify-center py-8">
            <Loader2 size={18} className="animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <ArrowDownToLine size={14} /> {tr("Sent to you")}
              </h3>
              {incoming.length ? (
                <ul className="space-y-2">{incoming.map((t) => row(t, "in"))}</ul>
              ) : (
                <p className="text-sm text-muted-foreground">{tr("Nothing yet. When someone sends you profiles, they show up here.")}</p>
              )}
            </section>
            <section className="space-y-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                <ArrowUpFromLine size={14} /> {tr("Sent from this workspace")}
              </h3>
              {outgoing.length ? (
                <ul className="space-y-2">{outgoing.map((t) => row(t, "out"))}</ul>
              ) : (
                <p className="text-sm text-muted-foreground">
                  {tr("None. Select profiles and choose Transfer to move them to another account.")}
                </p>
              )}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
