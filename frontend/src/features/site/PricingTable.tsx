"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Check, Sparkles, Users, Layers } from "lucide-react";
import type { Plan } from "@/content/site";
import { cn } from "@/lib/utils";

// Steps of the two sliders (a slider over these is easier to use than over 1…5,000)
const PROFILE_STEPS = [10, 25, 50, 100, 200, 300, 500, 750, 1000, 2000, 3000, 5000, 10000];
const MEMBER_STEPS = [0, 1, 2, 3, 5, 10, 15, 20, 30, 50];

const money = (n: number) => `$${n % 1 ? n.toFixed(2) : n}`;
/** per-profile cost: two decimals, or three below one cent */
const perProfile = (n: number) => `$${n >= 0.1 ? n.toFixed(2) : n.toFixed(3).replace(/0$/, "")}`;

/**
 * Plan finder + plans. Say how many profiles and people you need; the smallest plan that fits is marked,
 * and every plan shows what one profile costs.
 * `paidFrom` (e.g. "1 January 2027") is set during the launch offer: the prices are the prices after the
 * offer, and every button starts a free account instead of a payment.
 */
export default function PricingTable({ plans, paidFrom }: { plans: Plan[]; paidFrom?: string }) {
  const [yearly, setYearly] = useState(true);
  const [profileStep, setProfileStep] = useState(PROFILE_STEPS.indexOf(100));
  const [memberStep, setMemberStep] = useState(0);
  const needProfiles = PROFILE_STEPS[profileStep];
  const needMembers = MEMBER_STEPS[memberStep];

  const sorted = useMemo(() => [...plans].sort((a, b) => a.monthly - b.monthly), [plans]);
  const fit = sorted.find((p) => p.profiles >= needProfiles && p.members >= needMembers) ?? null;
  const monthlyPrice = (p: Plan) => (yearly ? Math.round((p.yearly / 12) * 100) / 100 : p.monthly);

  return (
    <div>
      {/* ── Plan finder ── */}
      <div className="mx-auto max-w-4xl rounded-2xl border border-border bg-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
              <Sparkles size={16} className="text-primary" /> Find your plan
            </p>
            <p className="mt-1 text-sm text-muted-foreground">Every plan has every feature — only the size changes.</p>
          </div>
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
                  "h-9 rounded-md px-4 text-sm font-medium transition-colors",
                  yearly === o.v ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                )}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-8 grid gap-8 md:grid-cols-2">
          <Slider
            icon={<Layers size={16} />}
            label="Profiles"
            value={needProfiles >= 10000 ? "10,000+" : needProfiles.toLocaleString("en-US")}
            step={profileStep}
            max={PROFILE_STEPS.length - 1}
            onChange={setProfileStep}
          />
          <Slider
            icon={<Users size={16} />}
            label="Team members"
            value={needMembers === 0 ? "Just you" : `You + ${needMembers >= 50 ? "50+" : needMembers}`}
            step={memberStep}
            max={MEMBER_STEPS.length - 1}
            onChange={setMemberStep}
          />
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-4 rounded-xl bg-muted/60 px-5 py-4" aria-live="polite">
          {fit ? (
            <>
              <p className="text-sm text-foreground">
                <span className="font-semibold">{fit.name}</span> fits you:{" "}
                <span className="font-semibold">{money(monthlyPrice(fit))}</span>
                <span className="text-muted-foreground"> / month</span>
                <span className="text-muted-foreground">
                  {" "}· {perProfile(monthlyPrice(fit) / Math.max(needProfiles, 1))} per profile you need
                </span>
              </p>
              <a href={`#plan-${fit.id}`} className="text-sm font-medium text-primary hover:underline tap">
                See {fit.name} ↓
              </a>
            </>
          ) : (
            <>
              <p className="text-sm text-foreground">
                More than our largest plan — we&apos;ll make one for your size.
              </p>
              <Link href="/contact" className="text-sm font-medium text-primary hover:underline tap">
                Talk to us →
              </Link>
            </>
          )}
        </div>
        {paidFrom && (
          <p className="mt-4 text-center text-xs text-muted-foreground">
            These prices start on {paidFrom}. Until then, every plan is free.
          </p>
        )}
      </div>

      {/* ── Plans ── */}
      <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {sorted.map((p) => {
          const price = monthlyPrice(p);
          const isFit = fit?.id === p.id;
          const free = p.monthly === 0 || !!paidFrom;
          return (
            <div
              key={p.id}
              id={`plan-${p.id}`}
              className={cn(
                "relative flex scroll-mt-24 flex-col rounded-2xl bg-card p-6 transition-shadow",
                isFit
                  ? "border-2 border-primary shadow-lg shadow-primary/10"
                  : p.highlight
                    ? "border border-primary/40"
                    : "border border-border",
              )}
            >
              <div className="absolute -top-3 left-6 flex gap-1.5">
                {isFit && (
                  <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-medium text-primary-foreground">
                    Fits you
                  </span>
                )}
                {p.highlight && (
                  <span className="rounded-full border border-border bg-card px-2.5 py-0.5 text-xs font-medium text-foreground">
                    Most popular
                  </span>
                )}
              </div>
              <h3 className="text-lg font-semibold text-foreground">{p.name}</h3>
              <p className="mt-1 min-h-10 text-sm text-muted-foreground">{p.description}</p>
              <p className="mt-5 text-4xl font-semibold text-foreground">
                {money(price)}
                <span className="text-sm font-normal text-muted-foreground"> / month</span>
              </p>
              <p className="mt-1 h-4 text-xs text-muted-foreground">
                {p.monthly > 0 && yearly ? `$${p.yearly} billed yearly` : p.monthly > 0 ? "billed monthly" : "free forever"}
              </p>

              {/* what one profile costs on this plan — the number to compare */}
              <div className="mt-5 grid grid-cols-2 divide-x divide-border rounded-lg border border-border text-center">
                <div className="px-2 py-2.5">
                  <p className="text-sm font-semibold text-foreground">{p.profiles.toLocaleString("en-US")}</p>
                  <p className="text-[11px] text-muted-foreground">profiles</p>
                </div>
                <div className="px-2 py-2.5">
                  <p className="text-sm font-semibold text-foreground">
                    {p.monthly > 0 ? perProfile(price / p.profiles) : "$0"}
                  </p>
                  <p className="text-[11px] text-muted-foreground">per profile</p>
                </div>
              </div>

              <Link
                href={free ? "/signup" : `/account/billing?plan=${p.id}&interval=${yearly ? "year" : "month"}`}
                className={cn("mt-5 w-full", isFit ? "btn-primary" : "btn-secondary")}
              >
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
    </div>
  );
}

function Slider({
  icon,
  label,
  value,
  step,
  max,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  step: number;
  max: number;
  onChange: (n: number) => void;
}) {
  const pct = (step / max) * 100;
  return (
    <label className="block">
      <span className="flex items-center justify-between text-sm">
        <span className="flex items-center gap-2 font-medium text-foreground">
          <span className="text-muted-foreground">{icon}</span>
          {label}
        </span>
        <span className="rounded-md bg-muted px-2 py-0.5 font-semibold tabular-nums text-foreground">{value}</span>
      </span>
      <input
        type="range"
        min={0}
        max={max}
        step={1}
        value={step}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-valuetext={value}
        className="mt-4 h-2 w-full cursor-pointer appearance-none rounded-full accent-primary"
        style={{ background: `linear-gradient(to right, var(--primary) ${pct}%, var(--muted) ${pct}%)` }}
      />
    </label>
  );
}
