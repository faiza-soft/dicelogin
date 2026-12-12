"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Check, Layers, MessageSquare, Users } from "lucide-react";
import type { Plan } from "@/content/site";
import { addonsMonthly, dollars, maxMembersOf, maxProfilesOf, NO_EXTRAS, perMonth, sellsMembers, sellsProfiles, type Extras } from "@/lib/addons";
import { cn } from "@/lib/utils";
import Stepper from "./Stepper";

/** per-profile cost: two decimals, or three below ten cents */
const perProfile = (n: number) => `$${n >= 0.1 ? n.toFixed(2) : n.toFixed(3).replace(/0$/, "")}`;
const count = (n: number) => n.toLocaleString("en-US");

/**
 * Free, the plans you size yourself (Business: choose the profiles and team members, the price follows, up to
 * the plan's maximum), and Custom for anything bigger — a talk with us, not a price.
 * `paidFrom` (e.g. "1 January 2027") is set during the launch offer: the prices are the prices after the
 * offer, and every button starts a free account instead of a payment.
 */
export default function PricingTable({ plans, paidFrom }: { plans: Plan[]; paidFrom?: string }) {
  const [yearly, setYearly] = useState(true);
  const [extras, setExtras] = useState<Record<string, Extras>>({});
  const sorted = useMemo(() => [...plans].sort((a, b) => a.monthly - b.monthly), [plans]);
  const extrasOf = (p: Plan) => extras[p.id] ?? NO_EXTRAS;
  const setFor = (p: Plan, e: Partial<Extras>) => setExtras((all) => ({ ...all, [p.id]: { ...extrasOf(p), ...e } }));
  // where Custom starts: past the biggest plan's maximum
  const sized = sorted.filter((p) => p.max?.profiles || p.max?.members);
  const top = sized.at(-1);
  const toCustom = () => document.getElementById("plan-custom")?.scrollIntoView({ behavior: "smooth", block: "center" });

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
        <p className="text-center text-sm text-muted-foreground">Every plan has every feature. Choose how many profiles and team members you need — you pay for that, nothing more.</p>
        {paidFrom && <p className="text-center text-xs text-muted-foreground">These prices start on {paidFrom}. Until then, every plan is free.</p>}
      </div>

      <div className="mx-auto mt-10 grid max-w-6xl gap-5 lg:grid-cols-3">
        {sorted.map((p) => {
          const e = extrasOf(p);
          const isFree = p.monthly === 0;
          const startsFree = isFree || !!paidFrom;
          const add = addonsMonthly(p, e);
          const price = perMonth(p, e, yearly);
          const profiles = p.profiles + e.profiles;
          const members = p.members + e.members;
          const resizable = sellsProfiles(p) || sellsMembers(p);
          const atMax = (!!p.max?.profiles && profiles >= p.max.profiles) || (!!p.max?.members && members >= p.max.members);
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
                {isFree
                  ? "free for good, no card needed"
                  : add > 0
                    ? `${dollars(yearly ? p.yearly : p.monthly)} plan + ${dollars(yearly ? add * 10 : add)} for your size, billed ${yearly ? "yearly" : "monthly"}`
                    : yearly
                      ? `${dollars(p.yearly)} billed yearly`
                      : "billed monthly"}
              </p>

              {resizable ? (
                <div className="mt-5 space-y-4 rounded-xl bg-muted/50 p-4">
                  <div>
                    <p className="mb-2 flex items-center justify-between gap-2 text-sm font-medium text-foreground">
                      <span className="flex items-center gap-1.5">
                        <Layers size={14} className="text-muted-foreground" /> Profiles
                      </span>
                      {sellsProfiles(p) && <span className="text-xs font-normal text-muted-foreground">+{p.addons.profileStep} for {dollars(p.addons.profilePack)}/mo</span>}
                    </p>
                    <Stepper
                      label="Profiles"
                      value={profiles}
                      min={p.profiles}
                      max={maxProfilesOf(p)}
                      step={Math.max(1, p.addons.profileStep)}
                      disabled={!sellsProfiles(p)}
                      onChange={(n) => setFor(p, { profiles: n - p.profiles })}
                    />
                    {sellsProfiles(p) && (
                      <input
                        type="range"
                        aria-label="Profiles (slider)"
                        min={p.profiles}
                        max={maxProfilesOf(p)}
                        step={Math.max(1, p.addons.profileStep)}
                        value={profiles}
                        onChange={(ev) => setFor(p, { profiles: Number(ev.target.value) - p.profiles })}
                        className="mt-3 w-full accent-primary"
                      />
                    )}
                    {p.max?.profiles ? (
                      <p className="flex justify-between text-[11px] tabular-nums text-muted-foreground">
                        <span>{count(p.profiles)}</span>
                        <span>{count(p.max.profiles)}</span>
                      </p>
                    ) : null}
                  </div>
                  <div>
                    <p className="mb-2 flex items-center justify-between gap-2 text-sm font-medium text-foreground">
                      <span className="flex items-center gap-1.5">
                        <Users size={14} className="text-muted-foreground" /> Team members
                      </span>
                      {sellsMembers(p) && <span className="text-xs font-normal text-muted-foreground">{dollars(p.addons.member)}/mo each</span>}
                    </p>
                    <Stepper
                      label="Team members"
                      value={members}
                      min={p.members}
                      max={maxMembersOf(p)}
                      step={1}
                      disabled={!sellsMembers(p)}
                      format={(n) => (n === 0 ? "Just you" : `You + ${n}`)}
                      onChange={(n) => setFor(p, { members: n - p.members })}
                    />
                  </div>
                </div>
              ) : (
                <dl className="mt-5 space-y-2 rounded-xl bg-muted/50 p-4 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-muted-foreground">
                      <Layers size={14} /> Profiles
                    </dt>
                    <dd className="font-semibold tabular-nums text-foreground">{count(p.profiles)}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="flex items-center gap-1.5 text-muted-foreground">
                      <Users size={14} /> Team members
                    </dt>
                    <dd className="font-semibold text-foreground">{p.members ? `You + ${p.members}` : "Just you"}</dd>
                  </div>
                </dl>
              )}

              {atMax ? (
                <button type="button" onClick={toCustom} className="mt-3 flex items-center gap-1 text-left text-xs font-medium text-primary hover:underline tap">
                  That&apos;s the most {p.name} goes to — need more? Custom plan <ArrowRight size={12} />
                </button>
              ) : (
                <p className="mt-3 text-xs text-muted-foreground">{isFree ? "Need more? Move to a paid plan any time." : `${perProfile(price / Math.max(profiles, 1))} per profile`}</p>
              )}

              <Link href={startsFree ? "/signup" : `/account/billing?${query}`} className={cn("mt-5 w-full", p.highlight ? "btn-primary" : "btn-secondary")}>
                {startsFree ? "Start free" : `Choose ${p.name}`}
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

        <CustomCard top={top} />
      </div>
    </div>
  );
}

/** Anything past the biggest plan's maximum: a plan made with us */
function CustomCard({ top }: { top?: Plan }) {
  const more = [
    top?.max?.profiles ? `More than ${count(top.max.profiles)} profiles` : "As many profiles as you need",
    top?.max?.members ? `More than ${top.max.members} team members` : "As many team members as you need",
  ];
  return (
    <div id="plan-custom" className="relative flex scroll-mt-24 flex-col rounded-2xl border border-border bg-card p-6">
      <h3 className="text-lg font-semibold text-foreground">Custom</h3>
      <p className="mt-1 min-h-10 text-sm text-muted-foreground">For agencies and large teams that outgrow {top?.name ?? "our plans"}.</p>
      <p className="mt-5 text-4xl font-semibold text-foreground">Let&apos;s talk</p>
      <p className="mt-1 min-h-8 text-xs text-muted-foreground">a price made for your size</p>
      <div className="mt-5 space-y-2 rounded-xl bg-muted/50 p-4 text-sm text-foreground">
        {more.map((m) => (
          <p key={m} className="flex items-center gap-1.5">
            <Layers size={14} className="shrink-0 text-muted-foreground" /> {m}
          </p>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted-foreground">Tell us your size and we&apos;ll send you a price.</p>
      <Link href="/contact" className="btn-secondary mt-5 w-full">
        <MessageSquare size={15} /> Contact sales
      </Link>
      <ul className="mt-6 space-y-2.5 text-sm">
        {["Everything in " + (top?.name ?? "every plan"), "Storage, API limits and payment terms to suit you", "Help moving in from another browser", "A person to talk to when you need one"].map((f) => (
          <li key={f} className="flex gap-2.5 text-foreground">
            <Check size={16} className="mt-0.5 shrink-0 text-primary" /> {f}
          </li>
        ))}
      </ul>
    </div>
  );
}
