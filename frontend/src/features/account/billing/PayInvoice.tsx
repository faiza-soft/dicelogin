"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Clock, ExternalLink, Loader2, ShieldCheck, X } from "lucide-react";
import { formatDay } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import PayWithCrypto from "./PayWithCrypto";
import type { GatewayOption, GatewayPayment, Invoice, Payment, PaymentMethod } from "./types";

type Props = {
  invoice: Invoice & { payment: Payment | null };
  gateways: GatewayOption[];
  /** wallets to send crypto to by hand (empty while that's turned off) */
  methods: PaymentMethod[];
  onSent: () => void;
  /** shown when no gateway or wallet is on (Admin → Settings: billing instructions) */
  fallback: string;
};

/**
 * Pay an open invoice on a gateway's own page (Cryptomus, …; the plan starts by itself once it's confirmed),
 * or, while staff have it on, by sending crypto to one of our wallets (TxID + screenshot, checked by staff)
 */
export default function PayInvoice({ invoice, gateways, methods, onSent, fallback }: Props) {
  const [busy, setBusy] = useState("");
  // crypto sent by hand, still being checked by staff
  const sent = invoice.payment;
  if (sent?.status === "pending") {
    return (
      <div className="flex items-start gap-3 rounded-md border border-warning/30 bg-warning/10 p-4">
        <Clock size={18} className="mt-0.5 shrink-0 text-warning" />
        <div className="min-w-0 text-sm">
          <p className="font-medium text-foreground">We&apos;re checking your payment</p>
          <p className="mt-1 text-muted-foreground">
            Sent {formatDay(sent.createdAt)} · {sent.coin} on {sent.networkLabel}. Your plan starts as soon as we confirm it — you&apos;ll get an email.
          </p>
          <p className="mt-2 break-all font-mono text-xs text-foreground">TxID {sent.txId}</p>
        </div>
      </div>
    );
  }

  if (!gateways.length) {
    if (methods.length) return <PayWithCrypto invoice={invoice} methods={methods} fallback={fallback} onSent={onSent} />;
    return <div className="whitespace-pre-line rounded-md border border-border bg-muted/60 p-3 text-sm text-foreground">{fallback}</div>;
  }

  const pay = async (g: GatewayOption) => {
    setBusy(g.id);
    try {
      const { payment } = await api<{ payment: GatewayPayment }>(`/billing/invoices/${invoice.id}/pay/${g.id}`, { method: "POST", noWorkspace: true });
      // the gateway's own page; it sends the customer back to Plan and billing
      window.location.assign(payment.url);
    } catch (err) {
      toast.error(errorMessage(err));
      setBusy("");
    }
  };

  return (
    <div className="space-y-3">
      {sent?.status === "rejected" && (
        <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
          <X size={16} className="mt-0.5 shrink-0 text-destructive" />
          <div className="min-w-0">
            <p className="font-medium text-foreground">We couldn&apos;t confirm the payment you sent</p>
            {sent.rejectReason && <p className="mt-0.5 text-muted-foreground">{sent.rejectReason}</p>}
          </div>
        </div>
      )}
      {gateways.map((g) => (
        <div key={g.id} className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="font-medium text-foreground">Pay with {g.name}</p>
            <p className="text-sm text-muted-foreground">{g.description}</p>
          </div>
          <button onClick={() => void pay(g)} disabled={!!busy} className="btn-primary shrink-0">
            {busy === g.id ? <Loader2 size={15} className="animate-spin" /> : <ExternalLink size={15} />}
            Pay {formatMoney(invoice.total, invoice.currency)}
          </button>
        </div>
      ))}
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <ShieldCheck size={13} /> You pay on {gateways.length === 1 ? `${gateways[0].name}'s` : "the gateway's"} own page and come back here; your plan
        starts as soon as the payment is confirmed.
      </p>
      {methods.length > 0 && (
        <details className="rounded-lg border border-border p-4">
          <summary className="cursor-pointer text-sm font-medium text-foreground">Or send crypto to our wallet yourself</summary>
          <div className="mt-4">
            <PayWithCrypto invoice={invoice} methods={methods} fallback={fallback} onSent={onSent} />
          </div>
        </details>
      )}
    </div>
  );
}
