"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import toast from "react-hot-toast";
import { FileText } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import Meter from "@/components/common/Meter";
import { ErrorNote, Loading, Panel, formatDay } from "@/components/common/Panel";
import AddToPlan from "@/features/account/billing/AddToPlan";
import ChoosePlan from "@/features/account/billing/ChoosePlan";
import InvoicesPanel from "@/features/account/billing/InvoicesPanel";
import PayInvoice from "@/features/account/billing/PayInvoice";
import PaymentReturn from "@/features/account/billing/PaymentReturn";
import { type Billing, type Interval } from "@/features/account/billing/types";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { useApiData } from "@/lib/useApiData";

function BillingPage() {
  const params = useSearchParams();
  const { data, error, loading, reload } = useApiData<Billing>("/billing");
  const [confirm, setConfirm] = useState<"cancel" | "void" | null>(null);
  const [busy, setBusy] = useState(false);
  // back from a gateway's payment page
  const [paying, setPaying] = useState(() => params.get("paying"));
  const stopWatching = () => {
    setPaying(null);
    const url = new URL(window.location.href);
    url.searchParams.delete("paying");
    window.history.replaceState(window.history.state, "", url);
  };

  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load billing."} onRetry={reload} />;

  const { plan, subscription, usage, openInvoice, invoices, launchPromoUntil } = data;
  // the plan as sold (its own limits and add-on prices), when it's still on sale
  const soldPlan = subscription ? data.plans.find((p) => p.id === subscription.planId) : undefined;
  const hasExtras = !!subscription && (subscription.extraProfiles > 0 || subscription.extraMembers > 0);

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

      {paying && <PaymentReturn invoiceId={paying} onPaid={() => void reload()} onDismiss={stopWatching} />}

      {data.grant && (
        <p className="rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm text-foreground">
          DiceLogin gave your account extra limits on top of your plan
          {data.grant.until ? `, until ${formatDay(data.grant.until)}` : ""}. The numbers below include them.
        </p>
      )}

      {(data.credit.available > 0 || data.credit.waiting > 0 || data.welcomePercent > 0) && (
        <p className="rounded-lg border border-success/30 bg-success/5 px-4 py-3 text-sm text-foreground">
          {data.welcomePercent > 0 && <>A friend invited you: {data.welcomePercent}% comes off your first payment. </>}
          {data.credit.available > 0 && <>You have {formatMoney(data.credit.available)} of credit; it comes off your next invoice by itself. </>}
          {data.credit.waiting > 0 && <>{formatMoney(data.credit.waiting)} more is on its way. </>}
          <Link href="/account/referrals" className="font-medium text-primary hover:underline">
            Referrals
          </Link>
        </p>
      )}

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
          {hasExtras && subscription && (
            <p className="mt-2 text-sm text-muted-foreground">
              Includes{" "}
              {[
                subscription.extraProfiles ? `${subscription.extraProfiles.toLocaleString("en-US")} extra profiles` : "",
                subscription.extraMembers ? `${subscription.extraMembers} extra team member${subscription.extraMembers === 1 ? "" : "s"}` : "",
              ]
                .filter(Boolean)
                .join(" and ")}
              .
            </p>
          )}
          {subscription?.priceLock && (
            <p className="mt-3 rounded-md bg-primary-soft px-3 py-2 text-sm text-foreground">
              Your price:{" "}
              {[
                subscription.priceLock.monthly !== null ? `${formatMoney(subscription.priceLock.monthly)} a month` : "",
                subscription.priceLock.yearly !== null ? `${formatMoney(subscription.priceLock.yearly)} a year` : "",
              ]
                .filter(Boolean)
                .join(" or ")}{" "}
              when you renew {plan.name}
              {subscription.priceLock.until ? `, until ${formatDay(subscription.priceLock.until)}` : ""}.
            </p>
          )}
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
            <p className="mt-2 max-w-prose text-sm text-muted-foreground">
              Until {formatDay(launchPromoUntil)}: unlimited profiles, team members and every feature — no payment needed. Paid plans start after that; you&apos;ll
              choose one here. Your profiles stay either way.
            </p>
          </Panel>
        ) : openInvoice ? (
          <Panel title="Waiting for payment" description={`Invoice ${openInvoice.number}`}>
            <p className="text-3xl font-semibold text-foreground">{formatMoney(openInvoice.total, openInvoice.currency)}</p>
            <p className="mt-1 text-sm text-muted-foreground">{openInvoice.description}</p>
            {openInvoice.dueAt && <p className="mt-1 text-sm font-medium text-foreground">Please pay by {formatDay(openInvoice.dueAt)}</p>}
            {openInvoice.note && <p className="mt-3 rounded-md bg-muted/60 px-3 py-2 text-sm text-foreground">{openInvoice.note}</p>}
            <p className="mt-4 text-sm text-muted-foreground">
              {openInvoice.payment?.status === "pending"
                ? "We're checking the payment you sent."
                : data.gateways?.length
                  ? "Pay below in crypto, on a secure payment page."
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
              Every plan has every feature. Add profiles and team members to your plan, or move to a bigger one — you&apos;ll get an invoice with the ways to pay.
            </p>
            <Link href="/pricing" className="btn-secondary mt-4">
              Compare plans
            </Link>
          </Panel>
        )}
      </div>

      {openInvoice && (
        <Panel title={`Pay invoice ${openInvoice.number}`} description={openInvoice.description}>
          <PayInvoice
            invoice={openInvoice}
            gateways={data.gateways ?? []}
            methods={data.paymentMethods ?? []}
            onSent={() => void reload()}
            fallback={data.paymentInstructions}
          />
        </Panel>
      )}

      {!launchPromoUntil && subscription && soldPlan && !subscription.cancelAtPeriodEnd && (
        <Panel title="Add profiles or team members" description={`More room on ${soldPlan.name}, starting as soon as it's paid.`}>
          <AddToPlan plan={soldPlan} subscription={subscription} onInvoice={() => void reload()} />
        </Panel>
      )}

      {!launchPromoUntil && (
        <Panel title={plan.id === "free" ? "Choose a plan" : "Change or renew your plan"}>
          <ChoosePlan
            plans={data.plans}
            currentPlanId={subscription?.planId ?? plan.id}
            current={subscription ? { profiles: subscription.extraProfiles, members: subscription.extraMembers } : undefined}
            initial={{
              plan: params.get("plan"),
              interval: (params.get("interval") as Interval) || undefined,
              profiles: params.get("profiles"),
              members: params.get("members"),
            }}
            onInvoice={() => void reload()}
          />
        </Panel>
      )}

      {/* reloads when the latest invoice appears or changes (checkout, payment, cancel) */}
      <InvoicesPanel key={invoices.slice(0, 3).map((i) => `${i.id}:${i.status}`).join()} />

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
