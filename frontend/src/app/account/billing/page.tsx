"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import toast from "react-hot-toast";
import { FileText, Receipt } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Meter from "@/components/common/Meter";
import Pill from "@/components/common/Badge";
import { ErrorNote, Loading, Panel, formatDay } from "@/components/common/Panel";
import ChoosePlan from "@/features/account/billing/ChoosePlan";
import PayWithCrypto from "@/features/account/billing/PayWithCrypto";
import { STATUS_LABEL, STATUS_TONE, type Billing, type Interval } from "@/features/account/billing/types";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";

function BillingPage() {
  const params = useSearchParams();
  const { data, error, loading, reload } = useApiData<Billing>("/billing");
  const [confirm, setConfirm] = useState<"cancel" | "void" | null>(null);
  const [busy, setBusy] = useState(false);

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load billing."} onRetry={reload} />;

  const { plan, subscription, usage, openInvoice, invoices, launchPromoUntil } = data;

  const act = async (path: string, done: string) => {
    setBusy(true);
    try {
      await api(path, { method: "POST", noWorkspace: true });
      toast.success(done);
      setConfirm(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader title="Plan and billing" description="Your own account's plan. Team members use the plan of the team they work in." />

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Panel title="Current plan">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <p className="text-2xl font-semibold text-foreground">{plan.name}</p>
            {subscription ? (
              <p className="text-sm text-muted-foreground">
                {subscription.cancelAtPeriodEnd ? "Ends" : "Paid until"} {formatDay(subscription.currentPeriodEnd)} · {subscription.interval === "year" ? "yearly" : "monthly"}
              </p>
            ) : launchPromoUntil ? (
              <p className="text-sm text-muted-foreground">Free until {formatDay(launchPromoUntil)}</p>
            ) : (
              <p className="text-sm text-muted-foreground">Choose a plan to open profiles</p>
            )}
          </div>
          {subscription?.cancelAtPeriodEnd && (
            <p className="mt-3 rounded-md bg-warning/10 px-3 py-2 text-sm text-foreground">
              Cancelled — you&apos;ll move to Free on {formatDay(subscription.currentPeriodEnd)}. Your profiles stay.
            </p>
          )}
          <div className="mt-5 space-y-4">
            <Meter label="Profiles" used={usage.profiles} limit={plan.profileLimit} />
            <Meter label="Team members (incl. invitations)" used={usage.members} limit={plan.memberLimit} />
          </div>
          {subscription && (
            <div className="mt-5">
              {subscription.cancelAtPeriodEnd ? (
                <button onClick={() => act("/billing/resume", "Your plan will continue.")} disabled={busy} className="btn-secondary">
                  Keep my plan
                </button>
              ) : (
                <button onClick={() => setConfirm("cancel")} className="btn-ghost hover:text-destructive">
                  Cancel plan
                </button>
              )}
            </div>
          )}
        </Panel>

        {launchPromoUntil ? (
          <Panel title="Launch offer">
            <p className="text-2xl font-semibold text-foreground">Everything is free</p>
            <p className="mt-2 text-sm text-muted-foreground">
              Until {formatDay(launchPromoUntil)}: unlimited profiles, team members and every feature — no payment needed. Paid plans start after that; you&apos;ll
              choose one here. Your profiles stay either way.
            </p>
          </Panel>
        ) : openInvoice ? (
          <Panel title="Waiting for payment" description={`Invoice ${openInvoice.number}`}>
            <p className="text-3xl font-semibold text-foreground">{formatMoney(openInvoice.total, openInvoice.currency)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{openInvoice.description}</p>
            <p className="mt-4 text-sm text-muted-foreground">
              {openInvoice.payment?.status === "pending"
                ? "We're checking the payment you sent."
                : data.paymentMethods.length
                  ? "Pay in crypto below, then send us the transaction ID and a screenshot."
                  : "See how to pay below."}
            </p>
            <p className="mt-2 text-xs text-muted-foreground">Your plan starts as soon as we confirm the payment.</p>
            <div className="mt-4 flex flex-wrap gap-2">
              <Link href={`/account/billing/invoices/${openInvoice.id}`} className="btn-secondary">
                <FileText size={14} /> View invoice
              </Link>
              {openInvoice.payment?.status !== "pending" && (
                <button onClick={() => setConfirm("void")} className="btn-ghost">
                  Cancel invoice
                </button>
              )}
            </div>
          </Panel>
        ) : (
          <Panel title="Need more?">
            <p className="text-sm text-muted-foreground">
              Every plan has every feature — bigger plans add profiles and team seats. Pick one below and you&apos;ll get an invoice with the ways to pay.
            </p>
            <Link href="/pricing" className="btn-secondary mt-4">
              Compare plans
            </Link>
          </Panel>
        )}
      </div>

      {openInvoice && (
        <Panel title={`Pay invoice ${openInvoice.number}`} description={openInvoice.description}>
          <PayWithCrypto invoice={openInvoice} methods={data.paymentMethods} fallback={data.paymentInstructions} onSent={() => void reload()} />
        </Panel>
      )}

      {!launchPromoUntil && (
        <Panel title={plan.id === "free" ? "Choose a plan" : "Change or renew your plan"}>
          <ChoosePlan
            plans={data.plans}
            currentPlanId={plan.id}
            initialPlan={params.get("plan")}
            initialInterval={(params.get("interval") as Interval) || undefined}
            onInvoice={() => void reload()}
          />
        </Panel>
      )}

      <Panel title="Invoices" bodyClassName="p-0">
        {invoices.length === 0 ? (
          <div className="flex items-center gap-3 p-5 text-sm text-muted-foreground">
            <Receipt size={16} /> No invoices yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Invoice</th>
                  <th className="px-4 py-2.5 font-medium">Date</th>
                  <th className="px-4 py-2.5 font-medium">For</th>
                  <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                  <th className="px-4 py-2.5 font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {invoices.map((i) => (
                  <tr key={i.id} className="border-t border-border">
                    <td className="px-4 py-3">
                      <Link href={`/account/billing/invoices/${i.id}`} className="font-mono text-xs font-medium text-foreground hover:text-primary">
                        {i.number}
                      </Link>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">{formatDay(i.createdAt)}</td>
                    <td className="px-4 py-3 text-foreground">{i.description}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-foreground">{formatMoney(i.total, i.currency)}</td>
                    <td className="px-4 py-3">
                      <Pill tone={STATUS_TONE[i.status]}>{STATUS_LABEL[i.status]}</Pill>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <ConfirmDialog
        open={confirm === "cancel"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Cancel your plan?"
        description={`You keep ${plan.name} until ${subscription ? formatDay(subscription.currentPeriodEnd) : ""}, then move to Free. Your profiles stay, but you can't add more above the Free limit.`}
        confirmLabel="Cancel plan"
        busy={busy}
        onConfirm={() => void act("/billing/cancel", "Your plan will end at the end of the period.")}
      />
      <ConfirmDialog
        open={confirm === "void"}
        onOpenChange={(o) => !o && setConfirm(null)}
        title="Cancel this invoice?"
        description="Don't pay it after cancelling. You can create a new one any time."
        confirmLabel="Cancel invoice"
        busy={busy}
        onConfirm={() => openInvoice && void act(`/billing/invoices/${openInvoice.id}/cancel`, "Invoice cancelled.")}
      />
    </div>
  );
}

export default function BillingPageWrapper() {
  return (
    <Suspense fallback={<Loading />}>
      <BillingPage />
    </Suspense>
  );
}
