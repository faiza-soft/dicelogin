"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, TriangleAlert } from "lucide-react";
import { api } from "@/lib/api";
import type { GatewayPayment } from "./types";

type Status = { invoiceStatus: string; payment: GatewayPayment | null };

/** keep asking this long before saying it may take longer */
const PATIENCE_MS = 10 * 60 * 1000;

/**
 * Back from a gateway's page (?paying=<invoice id>): asks every few seconds whether the payment is
 * confirmed, and says so. A crypto payment can take a few minutes while the network confirms it.
 */
export default function PaymentReturn({ invoiceId, onPaid, onDismiss }: { invoiceId: string; onPaid: () => void; onDismiss: () => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [since] = useState(() => Date.now());
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const ask = async () => {
      try {
        const s = await api<Status>(`/billing/invoices/${invoiceId}/payment-status`, { noWorkspace: true });
        if (!live) return;
        setStatus(s);
        if (s.invoiceStatus === "paid") {
          onPaid();
          return;
        }
        const p = s.payment?.status;
        if (p && p !== "pending") return;
      } catch {
        /* try again */
      }
      if (!live) return;
      if (Date.now() - since > PATIENCE_MS) setSlow(true);
      timer = setTimeout(() => void ask(), Date.now() - since > PATIENCE_MS ? 30_000 : 5_000);
    };
    void ask();
    return () => {
      live = false;
      clearTimeout(timer);
    };
    // onPaid changes every render of the page; the invoice is what matters
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoiceId, since]);

  const p = status?.payment?.status;
  const paid = status?.invoiceStatus === "paid";
  const box = "flex items-start gap-3 rounded-lg border px-4 py-3 text-sm";

  if (paid) {
    return (
      <div className={`${box} border-success/30 bg-success/5`}>
        <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-success" />
        <div className="flex-1">
          <p className="font-medium text-foreground">Payment confirmed — thank you!</p>
          <p className="text-muted-foreground">Your plan is active. A receipt is on its way to your email.</p>
        </div>
        <button onClick={onDismiss} className="text-xs font-medium text-muted-foreground hover:text-foreground">
          Close
        </button>
      </div>
    );
  }
  if (p === "wrong_amount" || p === "review") {
    return (
      <div className={`${box} border-warning/30 bg-warning/5`}>
        <TriangleAlert size={18} className="mt-0.5 shrink-0 text-warning" />
        <div className="flex-1">
          <p className="font-medium text-foreground">{p === "wrong_amount" ? "Less than the invoice arrived" : "We got your payment"}</p>
          <p className="text-muted-foreground">
            {p === "wrong_amount"
              ? "Your plan hasn't started yet. Our team has been told and will sort it out; you can also open a support ticket."
              : "It needs a quick look from our team before it counts; they've been told. You can also open a support ticket."}
          </p>
        </div>
      </div>
    );
  }
  if (p === "expired" || p === "failed") {
    return (
      <div className={`${box} border-border bg-muted/40`}>
        <TriangleAlert size={18} className="mt-0.5 shrink-0 text-muted-foreground" />
        <div className="flex-1">
          <p className="font-medium text-foreground">The payment didn&apos;t go through</p>
          <p className="text-muted-foreground">Nothing was charged for this invoice. You can try again below.</p>
        </div>
        <button onClick={onDismiss} className="text-xs font-medium text-muted-foreground hover:text-foreground">
          Close
        </button>
      </div>
    );
  }
  return (
    <div className={`${box} border-primary/20 bg-primary/5`} role="status">
      <Loader2 size={18} className="mt-0.5 shrink-0 animate-spin text-primary" />
      <div className="flex-1">
        <p className="font-medium text-foreground">Confirming your payment…</p>
        <p className="text-muted-foreground">
          {slow
            ? "This is taking longer than usual. You can leave this page: your plan starts by itself once the payment is confirmed, and we'll email you."
            : "A crypto payment can take a few minutes while the network confirms it. This page updates by itself."}
        </p>
      </div>
      <button onClick={onDismiss} className="text-xs font-medium text-muted-foreground hover:text-foreground">
        Hide
      </button>
    </div>
  );
}
