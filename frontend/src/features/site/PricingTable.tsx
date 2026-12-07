"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Check, Layers, Users } from "lucide-react";
import type { Plan } from "@/content/site";
import { addonsMonthly, dollars, MAX_EXTRA_MEMBERS, MAX_EXTRA_PROFILES, NO_EXTRAS, perMonth, periodPrice, sellsMembers, sellsProfiles, type Extras } from "@/lib/addons";
import { cn } from "@/lib/utils";
import Stepper from "./Stepper";

/** per-profile cost: two decimals, or three below ten cents */
const perProfile = (n: number) => `$${n >= 0.1 ? n.toFixed(2) : n.toFixed(3).replace(/0$/, "")}`;

/**
 * The plans, each sized inside its own card: add profiles (in packs) and team members to a plan instead of
 * jumping to the next one. The price follows. When the add-ons cost as much as a bigger plan that already
 * fits, the card says so.
 * `paidFrom` (e.g. "1 January 2027") is set during the launch offer: the prices are the prices after the
 * offer, and every button starts a free account instead of a payment.
 */
export default function PricingTable({ plans, paidFrom }: { plans: Plan[]; paidFrom?: string }) {
  const [yearly, setYearly] = useState(true);
  const [extras, setExtras] = useState<Record<string, Extras>>({});
  const sorted = useMemo(() => [...plans].sort((a, b) => a.monthly - b.monthly), [plans]);
  const extrasOf = (p: Plan) => extras[p.id] ?? NO_EXTRAS;
  const setFor = (p: Plan, e: Partial<Extras>) => setExtras((all) => ({ ...all, [p.id]: { ...extrasOf(p), ...e } }));

  return (
    <div>
      <div className="flex flex-col items-center gap-3">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-lg bg-muted p-1">
          {[
            { v: false, label: "Monthly" },
            { v: true, label: "Yearly · 2 months free" },
          ].map((o) => (
            <button
              key={o.label}
              role="radio"
              aria-checked={yearly === o.v}
              onClick={() => setYearly(o.v)}
              className={cn(
                "h-9 rounded-md px-4 text-sm font-medium transition-colors pointer-coarse:h-11",
                yearly === o.v ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        <p className="text-center text-sm text-muted-foreground">Every plan has every feature. Need a little more? Add profiles and team members to any plan.</p>
        {paidFrom && <p className="text-center text-xs text-muted-foreground">These prices start on {paidFrom}. Until then, every plan is free.</p>}
      </div>

      <div className="mt-10 grid gap-5 md:grid-cols-2 xl:grid-cols-4">
        {sorted.map((p, i) => {
          const e = extrasOf(p);
          const free = p.monthly === 0 || !!paidFrom;
          const add = addonsMonthly(p, e);
          const price = perMonth(p, e, yearly);
          const profiles = p.profiles + e.profiles;
          const members = p.members + e.members;
          // a bigger plan that already fits this size for the same money or less
          const better = add > 0 ? sorted.slice(i + 1).find((b) => b.profiles >= profiles && b.members >= members && periodPrice(b, NO_EXTRAS, yearly) <= periodPrice(p, e, yearly)) : undefined;
          const query = new URLSearchParams({ plan: p.id, interval: yearly ? "year" : "month" });
          if (e.profiles) query.set("profiles", String(e.profiles));
          if (e.members) query.set("members", String(e.members));

          return (
            <div
              key={p.id}
              id={`plan-${p.id}`}
              className={cn(
                "relative flex scroll-mt-24 flex-col rounded-2xl bg-card p-6",
                p.highlight ? "border-2 border-primary shadow-lg shadow-primary/10" : "border border-border",
              )}
            >
              {p.highlight && (
                <span className="absolute -top-3 left-6 rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">Most popular</span>
              )}
              <h3 className="text-lg font-semibold text-foreground">{p.name}</h3>
              <p className="mt-1 min-h-10 text-sm text-muted-foreground">{p.description}</p>

              <p className="mt-5 text-4xl font-semibold tabular-nums text-foreground">
                {dollars(price)}
                <span className="text-sm font-normal text-muted-foreground"> / month</span>
              </p>
              <p className="mt-1 min-h-8 text-xs text-muted-foreground" aria-live="polite">
                {p.monthly === 0
                  ? "free forever"
                  : add > 0
                    ? `${dollars(yearly ? p.yearly : p.monthly)} plan + ${dollars(yearly ? add * 10 : add)} add-ons, billed ${yearly ? "yearly" : "monthly"}`
                    : yearly
                      ? `${dollars(p.yearly)} billed yearly`
                      : "billed monthly"}
              </p>

              <div className="mt-5 space-y-4 rounded-xl bg-muted/50 p-4">
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <Layers size={14} className="text-muted-foreground" /> Profiles
                  </p>
                  <Stepper
                    label="Profiles"
                    value={profiles}
                    min={p.profiles}
                    max={p.profiles + MAX_EXTRA_PROFILES}
                    step={Math.max(1, p.addons.profileStep)}
                    disabled={!sellsProfiles(p)}
                    onChange={(n) => setFor(p, { profiles: n - p.profiles })}
                  />
                  {sellsProfiles(p) && (
                    <p className="mt-1.5 text-xs text-muted-foreground">
                      +{p.addons.profileStep} profiles for {dollars(p.addons.profilePack)}/mo
                    </p>
                  )}
                </div>
                <div>
                  <p className="mb-2 flex items-center gap-1.5 text-sm font-medium text-foreground">
                    <Users size={14} className="text-muted-foreground" /> Team members
                  </p>
                  <Stepper
                    label="Team members"
                    value={members}
                    min={p.members}
                    max={p.members + MAX_EXTRA_MEMBERS}
                    step={1}
                    disabled={!sellsMembers(p)}
                    format={(n) => (n === 0 ? "Just you" : `You + ${n}`)}
                    onChange={(n) => setFor(p, { members: n - p.members })}
                  />
                  {sellsMembers(p) && <p className="mt-1.5 text-xs text-muted-foreground">{dollars(p.addons.member)}/mo per extra member</p>}
                </div>
              </div>

              {better ? (
                <button
                  type="button"
                  onClick={() => document.getElementById(`plan-${better.id}`)?.scrollIntoView({ behavior: "smooth", block: "center" })}
                  className="mt-3 flex items-center gap-1 text-left text-xs font-medium text-primary hover:underline tap"
                >
                  {better.name} gives you more for {dollars(perMonth(better, NO_EXTRAS, yearly))}/mo <ArrowRight size={12} />
                </button>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">
                  {p.monthly > 0 ? `${perProfile(price / Math.max(profiles, 1))} per profile` : " "}
                </p>
              )}

              <Link href={free ? "/signup" : `/account/billing?${query}`} className={cn("mt-5 w-full", p.highlight ? "btn-primary" : "btn-secondary")}>
                {free ? "Start free" : `Choose ${p.name}`}
              </Link>
              <ul className="mt-6 space-y-2.5 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2.5 text-foreground">
                    <Check size={16} className="mt-0.5 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>

      <p className="mt-8 text-center text-sm text-muted-foreground">
        Bigger than this?{" "}
        <Link href="/contact" className="font-medium text-primary hover:underline tap">
          Talk to us
        </Link>{" "}
        and we&apos;ll make a plan for your size.
      </p>
    </div>
  );
}
