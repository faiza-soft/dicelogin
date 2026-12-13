"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ArrowLeft, Printer } from "lucide-react";
import Logo from "@/components/brand/Logo";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, formatDay } from "@/components/common/Panel";
import { PAYMENT_LABEL, PAYMENT_TONE, STATUS_LABEL, STATUS_TONE, type Invoice, type Payment } from "@/features/account/billing/types";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";
import { CONTACT_EMAIL } from "@/content/site";
import type { PublicSiteSettings } from "@/lib/siteSettings";

type Full = Invoice & { providerRef: string | null; user: { email: string }; payments: Payment[] };

export default function InvoicePage() {
  const { id } = useParams<{ id: string }>();
  const { data, error, loading, reload } = useApiData<{ invoice: Full }>(`/billing/invoices/${id}`);
  const site = useApiData<PublicSiteSettings>("/public/site");
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Invoice not found."} onRetry={reload} />;
  const i = data.invoice;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between print:hidden">
        <Link href="/account/billing" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
          <ArrowLeft size={14} /> Billing
        </Link>
        <button onClick={() => window.print()} className="btn-secondary">
          <Printer size={14} /> Print or save as PDF
        </button>
      </div>

      <article className="mx-auto max-w-3xl rounded-lg border border-border bg-card p-8 print:border-0 print:p-0">
        <header className="flex flex-wrap items-start justify-between gap-6">
          <div>
            <Logo height={28} />
            <p className="mt-3 text-sm text-muted-foreground">{site.data?.contactEmail ?? CONTACT_EMAIL}</p>
          </div>
          <div className="text-right">
            <h1 className="text-2xl font-semibold text-foreground">Invoice</h1>
            <p className="mt-1 font-mono text-sm text-foreground">{i.number}</p>
            <p className="mt-1 text-sm text-muted-foreground">{formatDay(i.createdAt)}</p>
            <div className="mt-2">
              <Pill tone={STATUS_TONE[i.status]}>{STATUS_LABEL[i.status]}</Pill>
            </div>
          </div>
        </header>

        <section className="mt-8">
          <p className="text-xs font-medium uppercase tracking-wide text-subtle-foreground">Billed to</p>
          <p className="mt-1 text-sm text-foreground">{i.user.email}</p>
          {i.dueAt && i.status === "open" && <p className="mt-3 text-sm font-medium text-foreground">Please pay by {formatDay(i.dueAt)}</p>}
          {i.note && <p className="mt-3 text-sm text-muted-foreground">{i.note}</p>}
        </section>

        <table className="mt-8 w-full text-left text-sm">
          <thead className="border-b border-border text-xs text-muted-foreground">
            <tr>
              <th className="py-2 font-medium">Description</th>
              <th className="py-2 text-right font-medium">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-border">
              <td className="py-3 text-foreground">{i.description}</td>
              <td className="py-3 text-right tabular-nums text-foreground">{formatMoney(i.subtotal, i.currency)}</td>
            </tr>
            {i.discount > 0 && (
              <tr className="border-b border-border">
                <td className="py-3 text-muted-foreground">{i.discountLabel || `Coupon ${i.couponCode}`}</td>
                <td className="py-3 text-right tabular-nums text-muted-foreground">−{formatMoney(i.discount, i.currency)}</td>
              </tr>
            )}
            {i.creditUsed > 0 && (
              <tr className="border-b border-border">
                <td className="py-3 text-muted-foreground">Account credit</td>
                <td className="py-3 text-right tabular-nums text-muted-foreground">−{formatMoney(i.creditUsed, i.currency)}</td>
              </tr>
            )}
          </tbody>
          <tfoot>
            <tr>
              <td className="pt-4 font-semibold text-foreground">Total</td>
              <td className="pt-4 text-right text-lg font-semibold tabular-nums text-foreground">{formatMoney(i.total, i.currency)}</td>
            </tr>
          </tfoot>
        </table>

        <footer className="mt-8 space-y-1 text-sm text-muted-foreground">
          {i.paidAt && (
            <p>
              Paid {formatDay(i.paidAt)}
              {i.providerRef ? ` · reference ${i.providerRef}` : ""}
            </p>
          )}
          {i.amountPaid !== null && i.amountPaid !== i.total && <p>Received {formatMoney(i.amountPaid, i.currency)}</p>}
          {i.refundedAt && <p>Refunded {formatDay(i.refundedAt)}</p>}
          {i.voidedAt && <p>Cancelled {formatDay(i.voidedAt)}</p>}
        </footer>
      </article>

      {i.payments.length > 0 && (
        <section className="mx-auto max-w-3xl rounded-lg border border-border bg-card print:hidden">
          <h2 className="border-b border-border px-5 py-3 text-sm font-semibold text-foreground">Payments you sent</h2>
          <ul>
            {i.payments.map((p) => (
              <li key={p.id} className="space-y-1 border-b border-border px-5 py-3 text-sm last:border-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill tone={PAYMENT_TONE[p.status]}>{PAYMENT_LABEL[p.status]}</Pill>
                  <span className="text-foreground">
                    {p.coin} on {p.networkLabel}
                  </span>
                  <span className="text-muted-foreground">· {formatDay(p.createdAt)}</span>
                </div>
                <p className="break-all font-mono text-xs text-muted-foreground">TxID {p.txId}</p>
                {p.status === "rejected" && p.rejectReason && <p className="text-xs text-destructive">{p.rejectReason}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
