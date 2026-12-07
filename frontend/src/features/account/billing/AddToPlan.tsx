"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Layers, Loader2, Users } from "lucide-react";
import { formatDay } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { dollars, fromApi, MAX_EXTRA_MEMBERS, MAX_EXTRA_PROFILES, sellsMembers, sellsProfiles } from "@/lib/addons";
import { formatMoney, type ApiPlan } from "@/lib/money";
import Stepper from "@/features/site/Stepper";
import QuoteLines from "./QuoteLines";
import type { Billing, Invoice } from "./types";
import { useQuote } from "./useQuote";

/** More profiles or team members on the plan that is running — paid for the time left, same renewal date */
export default function AddToPlan({
  plan: apiPlan,
  subscription,
  onInvoice,
}: {
  plan: ApiPlan;
  subscription: NonNullable<Billing["subscription"]>;
  onInvoice: (invoice: Invoice) => void;
}) {
  const plan = fromApi(apiPlan);
  const [profiles, setProfiles] = useState(subscription.extraProfiles);
  const [members, setMembers] = useState(subscription.extraMembers);
  const [busy, setBusy] = useState(false);
  const changed = profiles !== subscription.extraProfiles || members !== subscription.extraMembers;
  const { quote, error, loading } = useQuote(changed ? { kind: "addons", extraProfiles: profiles, extraMembers: members } : null);

  if (!sellsProfiles(plan) && !sellsMembers(plan)) return null;

  const buy = async () => {
    setBusy(true);
    try {
      const r = await api<{ invoice: Invoice }>("/billing/addons", {
        method: "POST",
        body: { extraProfiles: profiles, extraMembers: members },
        noWorkspace: true,
      });
      onInvoice(r.invoice);
      toast.success("Invoice created. The extra profiles and members start as soon as it's paid.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          You pay only for the time left until {formatDay(subscription.currentPeriodEnd)}; after that they renew with your plan. To have fewer, choose the smaller
          size when you renew.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {sellsProfiles(plan) && (
            <div>
              <p className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 text-foreground">
                  <Layers size={14} className="text-muted-foreground" /> Profiles
                </span>
                <span className="text-xs text-muted-foreground">
                  +{plan.addons.profileStep} for {dollars(plan.addons.profilePack)}/mo
                </span>
              </p>
              <Stepper
                label="Profiles"
                value={plan.profiles + profiles}
                min={plan.profiles + subscription.extraProfiles}
                max={plan.profiles + MAX_EXTRA_PROFILES}
                step={plan.addons.profileStep}
                onChange={(n) => setProfiles(n - plan.profiles)}
              />
            </div>
          )}
          {sellsMembers(plan) && (
            <div>
              <p className="mb-2 flex items-center justify-between gap-2 text-sm">
                <span className="flex items-center gap-1.5 text-foreground">
                  <Users size={14} className="text-muted-foreground" /> Team members
                </span>
                <span className="text-xs text-muted-foreground">{dollars(plan.addons.member)}/mo each</span>
              </p>
              <Stepper
                label="Team members"
                value={plan.members + members}
                min={plan.members + subscription.extraMembers}
                max={plan.members + MAX_EXTRA_MEMBERS}
                step={1}
                format={(n) => (n === 0 ? "Just you" : `You + ${n}`)}
                onChange={(n) => setMembers(n - plan.members)}
              />
            </div>
          )}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-muted/40 p-4">
        {changed ? (
          <>
            <QuoteLines quote={quote} error={error} loading={loading} />
            <button onClick={buy} disabled={!quote || loading || busy} className="btn-primary mt-4 w-full disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} Get invoice{quote ? ` · ${formatMoney(quote.total, quote.currency)}` : ""}
            </button>
          </>
        ) : (
          <p className="text-sm text-muted-foreground">Use + to add profiles or team members.</p>
        )}
      </div>
    </div>
  );
}
