"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight, Check, Layers, Minus, MessageSquare, Plus, Sparkles, Users } from "lucide-react";
import type { Plan } from "@/content/site";
import { addonsPeriod, discountOf, dollars, MAX_EXTRA_MEMBERS, maxMembersOf, maxProfilesOf, periodPrice, perMonth, sellsMembers, sellsProfiles } from "@/lib/addons";
import { cn } from "@/lib/utils";

/** per-profile cost: two decimals, or three below ten cents */
const perProfile = (n: number) => `$${n >= 0.1 ? n.toFixed(2) : n.toFixed(3).replace(/0$/, "")}`;
const count = (n: number) => n.toLocaleString("en-US");
const membersText = (n: number) => (n === 0 ? "Just you" : `You + ${n}`);

/** a size: profiles and team members in all (what a plan includes plus add-ons) */
type Size = { profiles: number; members: number };
/** a fixed plan (Free): nothing to add */
const isFixed = (p: Plan) => !sellsProfiles(p) && !sellsMembers(p);
/** the size as the plan sells it: at least what it includes, whole packs of profiles, at most its maximum */
const snapInto = (p: Plan, s: Size): Size => {
  if (isFixed(p)) return { profiles: p.profiles, members: p.members };
  const step = Math.max(1, p.addons.profileStep);
  return {
    profiles: Math.min(maxProfilesOf(p), p.profiles + Math.ceil(Math.max(0, s.profiles - p.profiles) / step) * step),
    members: Math.min(maxMembersOf(p), Math.max(p.members, s.members)),
  };
};
/** sizes a plan is sold at, smallest first (capped, for plans with no maximum) */
const sizesOf = (p: Plan) => {
  if (!sellsProfiles(p)) return [p.profiles];
  const out: number[] = [];
  for (let n = p.profiles; n <= maxProfilesOf(p) && out.length < 400; n += p.addons.profileStep) out.push(n);
  return out;
};

/**
 * One size builder for every plan. The number of browser profiles picks the plan (Free, then Pro, then Business,
 * and Custom past Business's maximum); team members don't: adding or removing them stays on the same plan and only
 * changes the price (Free is just you). The price is worked out line by line. The tiers sit under the builder;
 * picking one sets the builder to its starting number of profiles.
 * `paidFrom` (e.g. "1 January 2027") is set during the launch offer: the prices are the prices after the
 * offer, and every button starts a free account instead of a payment.
 */
export default function PricingTable({ plans, paidFrom }: { plans: Plan[]; paidFrom?: string }) {
  const [yearly, setYearly] = useState(true);
  const sorted = useMemo(() => [...plans].sort((a, b) => a.monthly - b.monthly), [plans]);
  // the yearly discount the plans are sold with (one setting, the same for every plan)
  const discount = discountOf(sorted.find((p) => p.monthly > 0) ?? sorted[0]);
  const resizable = sorted.filter((p) => !isFixed(p));
  const top = resizable.at(-1);
  // past this many profiles, it's a Custom plan
  const highest = Math.max(...sorted.map((p) => (isFixed(p) ? p.profiles : maxProfilesOf(p))));
  const hasCustom = !!top?.max?.profiles;
  /** every size the profiles control stops at; the last one past the maximum means Custom */
  const stops = useMemo(() => {
    const all = [...new Set(sorted.flatMap(sizesOf))].sort((a, b) => a - b);
    return hasCustom ? [...all, highest + 1] : all;
  }, [sorted, hasCustom, highest]);

  const start = sorted.find((p) => p.highlight) ?? resizable[0] ?? sorted[0];
  // the profiles and the team asked for (a plan's included team members count as asked for none)
  const [size, setSize] = useState<Size>({ profiles: start.profiles, members: 0 });

  /** the plan these profiles go on (none: Custom) */
  const planFor = (profiles: number) => sorted.find((p) => profiles <= (isFixed(p) ? p.profiles : maxProfilesOf(p)));
  const plan = planFor(size.profiles);
  const isCustom = !plan;
  const sized = plan ? snapInto(plan, size) : size;
  const extras = plan ? { profiles: sized.profiles - plan.profiles, members: sized.members - plan.members } : { profiles: 0, members: 0 };

  // the profiles control: the nearest stop, and moving one stop up or down
  const stopIndex = Math.max(0, stops.findIndex((n) => n >= (isCustom ? size.profiles : sized.profiles)));
  const setProfiles = (n: number) => setSize((s) => ({ ...s, profiles: n }));
  // the team control: within the plan (at least what it includes, at most its maximum); Free is just you
  const members = sized.members;
  const memberMin = plan ? plan.members : 0;
  const memberMax = plan ? (isFixed(plan) ? plan.members : maxMembersOf(plan)) : MAX_EXTRA_MEMBERS;
  const setMembers = (n: number) => setSize((s) => ({ ...s, members: n }));
  const teamNote = !plan
    ? null
    : isFixed(plan)
      ? `${plan.name} is just you — team members come with ${resizable[0]?.name ?? "a paid plan"}.`
      : plan.max?.members && members >= plan.max.members
        ? `${plan.name} goes up to ${plan.max.members} team members — talk to us about a Custom plan for more.`
        : plan.members
          ? `${membersText(plan.members)} included in ${plan.name}; more cost ${dollars(plan.addons.member)}/mo each.`
          : `${dollars(plan.addons.member)}/mo each — your plan stays ${plan.name}.`;

  return (
    <div>
      <div className="flex flex-col items-center gap-3">
        <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-full border border-border bg-card p-1 shadow-xs">
          {[
            { v: false, label: "Pay monthly" },
            { v: true, label: "Pay yearly" },
          ].map((o) => (
            <button
              key={o.label}
              role="radio"
              aria-checked={yearly === o.v}
              onClick={() => setYearly(o.v)}
              className={cn(
                "flex h-9 items-center gap-2 rounded-full px-4 text-sm font-medium transition-colors pointer-coarse:h-11",
                yearly === o.v ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {o.label}
              {o.v && <span className={cn("rounded-full px-1.5 py-px text-[10px] font-semibold", yearly ? "bg-background/20" : "bg-primary-soft text-primary")}>{discount}% off</span>}
            </button>
          ))}
        </div>
        {paidFrom && <p className="text-center text-xs text-muted-foreground">These prices start on {paidFrom}. Until then, every plan is free.</p>}
      </div>

      {/* the builder */}
      <div className="mx-auto mt-10 grid max-w-6xl overflow-hidden rounded-3xl border border-border bg-card shadow-sm lg:grid-cols-[1.45fr_1fr]">
        <div className="p-6 sm:p-8">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-primary">Build your plan</p>
          <h3 className="mt-1 text-xl font-semibold text-foreground">How big is your setup?</h3>
          <p className="mt-1 text-sm text-muted-foreground">Every plan has every feature. Tell us the size — we pick the plan and work out the price.</p>

          {/* profiles */}
          <div className="mt-8">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Layers size={15} className="text-muted-foreground" /> Browser profiles
              </p>
              <div className="flex items-center gap-2">
                <RoundButton label="Fewer profiles" disabled={stopIndex <= 0} onClick={() => setProfiles(stops[stopIndex - 1])}>
                  <Minus size={15} />
                </RoundButton>
                <output aria-live="polite" className="min-w-24 text-center text-3xl font-semibold tabular-nums text-foreground">
                  {isCustom ? `${count(highest)}+` : count(sized.profiles)}
                </output>
                <RoundButton label="More profiles" disabled={stopIndex >= stops.length - 1} onClick={() => setProfiles(stops[stopIndex + 1])}>
                  <Plus size={15} />
                </RoundButton>
              </div>
            </div>
            <TierRail stops={stops} index={stopIndex} tiers={sorted} hasCustom={hasCustom} highest={highest} onPick={(i) => setProfiles(stops[i])} active={plan?.id ?? "custom"} />
          </div>

          {/* team members */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-dashed border-border pt-6">
            <div>
              <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                <Users size={15} className="text-muted-foreground" /> Team members
              </p>
              <p className="mt-0.5 text-xs text-muted-foreground">People who work in your profiles with you</p>
            </div>
            <div className="flex items-center gap-2">
              <RoundButton label="Fewer team members" disabled={members <= memberMin} onClick={() => setMembers(members - 1)}>
                <Minus size={15} />
              </RoundButton>
              <output aria-live="polite" className="min-w-24 text-center text-base font-semibold tabular-nums text-foreground">
                {membersText(members)}
              </output>
              <RoundButton label="More team members" disabled={members >= memberMax} onClick={() => setMembers(members + 1)}>
                <Plus size={15} />
              </RoundButton>
            </div>
            {teamNote && <p className="w-full text-xs text-muted-foreground" role="status">{teamNote}</p>}
          </div>
        </div>

        {/* the result */}
        <Receipt plan={plan} sized={sized} extras={extras} yearly={yearly} paidFrom={paidFrom} top={top} />
      </div>

      {/* the tiers */}
      <div className="mx-auto mt-6 grid max-w-6xl gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {sorted.map((p) => {
          const active = plan?.id === p.id;
          return (
            <button
              key={p.id}
              type="button"
              id={`plan-${p.id}`}
              aria-pressed={active}
              onClick={() => setProfiles(p.profiles)}
              className={cn(
                "group relative flex scroll-mt-24 flex-col rounded-2xl border p-5 text-left transition-colors",
                active ? "border-foreground bg-card" : "border-border bg-card/60 hover:border-foreground/30",
              )}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="text-base font-semibold text-foreground">{p.name}</span>
                {active ? (
                  <span className="rounded-full bg-foreground px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-background">Your size</span>
                ) : p.highlight ? (
                  <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-primary">Popular</span>
                ) : null}
              </span>
              <span className="mt-1 text-sm text-muted-foreground">{rangeOf(p)}</span>
              <span className="mt-3 text-lg font-semibold tabular-nums text-foreground">
                {p.monthly === 0 ? <>$0<span className="text-xs font-normal text-muted-foreground"> forever</span></> : <>from {dollars(perMonth(p, { profiles: 0, members: 0 }, yearly))}<span className="text-xs font-normal text-muted-foreground">/mo</span></>}
              </span>
              <ul className="mt-4 space-y-2 text-sm">
                {p.features.map((f) => (
                  <li key={f} className="flex gap-2 text-foreground">
                    <Check size={15} className="mt-0.5 shrink-0 text-primary" /> {f}
                  </li>
                ))}
              </ul>
            </button>
          );
        })}
        {hasCustom && top && (
          <button
            type="button"
            id="plan-custom"
            aria-pressed={isCustom}
            onClick={() => setProfiles(highest + 1)}
            className={cn(
              "relative flex scroll-mt-24 flex-col rounded-2xl border border-dashed p-5 text-left transition-colors",
              isCustom ? "border-foreground bg-card" : "border-border bg-card/60 hover:border-foreground/30",
            )}
          >
            <span className="flex items-center justify-between gap-2">
              <span className="text-base font-semibold text-foreground">Custom</span>
              {isCustom && <span className="rounded-full bg-foreground px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-background">Your size</span>}
            </span>
            <span className="mt-1 text-sm text-muted-foreground">
              {top.max?.profiles ? `More than ${count(top.max.profiles)} profiles` : "Any size"}
            </span>
            <span className="mt-3 text-lg font-semibold text-foreground">Let&apos;s talk</span>
            <ul className="mt-4 space-y-2 text-sm">
              {[`Everything in ${top.name}`, "Storage, API limits and payment terms to suit you", "Help moving in from another browser", "A person to talk to when you need one"].map((f) => (
                <li key={f} className="flex gap-2 text-foreground">
                  <Check size={15} className="mt-0.5 shrink-0 text-primary" /> {f}
                </li>
              ))}
            </ul>
          </button>
        )}
      </div>
    </div>
  );
}

/** "Up to 100 profiles · 2 members": the most a plan goes to */
function rangeOf(p: Plan) {
  const profiles = isFixed(p) || !p.max?.profiles ? `${count(p.profiles)} profiles` : `Up to ${count(p.max.profiles)} profiles`;
  const members = isFixed(p)
    ? p.members ? `you + ${p.members}` : "just you"
    : p.max?.members
      ? `${p.max.members} members`
      : "any team size";
  return `${profiles} · ${members}`;
}

function RoundButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-9 shrink-0 place-items-center rounded-full border border-border text-foreground transition-colors hover:bg-accent disabled:pointer-events-none disabled:opacity-35 pointer-coarse:size-11"
    >
      {children}
    </button>
  );
}

/**
 * The profiles slider on a log scale (5 and 3,000 both get room), with each plan's stretch marked under it.
 */
function TierRail({
  stops,
  index,
  tiers,
  hasCustom,
  highest,
  active,
  onPick,
}: {
  stops: number[];
  index: number;
  tiers: Plan[];
  hasCustom: boolean;
  highest: number;
  active: string;
  onPick: (i: number) => void;
}) {
  // each plan's stretch of the rail (Custom: past the last plan); a plan sold at one size gets a narrow stretch,
  // a plan you size yourself a wide one, its sizes spread on a log scale inside it
  const bands = [
    ...tiers.map((p) => ({ id: p.id, name: p.name, sizes: sizesOf(p) })),
    ...(hasCustom ? [{ id: "custom", name: "Custom", sizes: [highest + 1] }] : []),
  ];
  const weight = (b: { sizes: number[] }) => (b.sizes.length > 1 ? 2 : 1);
  const total = bands.reduce((t, b) => t + weight(b), 0);
  let cursor = 0;
  const edges = bands.map((b) => {
    const left = cursor;
    cursor += (weight(b) / total) * 100;
    return { id: b.id, name: b.name, from: b.sizes[0], to: b.sizes.at(-1)!, left, right: cursor };
  });
  /** where a size sits on the rail, 0–100 */
  const at = (n: number) => {
    const e = edges.find((x) => n <= x.to) ?? edges.at(-1)!;
    if (e.from === e.to) return (e.left + e.right) / 2;
    const pad = (e.right - e.left) * 0.06;
    const t = (Math.log(Math.max(n, e.from)) - Math.log(e.from)) / (Math.log(e.to) - Math.log(e.from));
    return e.left + pad + t * (e.right - e.left - 2 * pad);
  };
  const places = stops.map(at);
  const nearest = (pct: number) => places.reduce((best, x, i) => (Math.abs(x - pct) < Math.abs(places[best] - pct) ? i : best), 0);
  const pos = places[index];
  const shown = (n: number) => (hasCustom && n > highest ? `${count(highest)}+` : count(n));

  return (
    <div className="mt-5">
      <div className="relative h-2 rounded-full bg-muted">
        <div className="absolute inset-y-0 left-0 rounded-full bg-primary transition-[width]" style={{ width: `${pos}%` }} />
        {edges.slice(1).map((e) => (
          <span key={e.id} className="absolute top-1/2 h-3.5 w-px -translate-y-1/2 bg-background" style={{ left: `${e.left}%` }} />
        ))}
        <span
          className="pointer-events-none absolute top-1/2 size-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-primary bg-card shadow-md transition-[left]"
          style={{ left: `${pos}%` }}
        />
        <input
          type="range"
          aria-label="Browser profiles"
          aria-valuetext={`${shown(stops[index])} profiles`}
          min={0}
          max={1000}
          value={Math.round(pos * 10)}
          onChange={(ev) => onPick(nearest(Number(ev.target.value) / 10))}
          className="absolute -inset-y-3 inset-x-0 w-full cursor-pointer opacity-0"
        />
      </div>
      <div className="relative mt-3 h-5 sm:h-10">
        {edges.map((e) => (
          <button
            key={e.id}
            type="button"
            onClick={() => onPick(Math.max(0, stops.indexOf(e.from)))}
            className={cn(
              "absolute top-0 flex flex-col items-center overflow-hidden rounded-md px-1 text-center transition-colors",
              e.id === active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
            style={{ left: `${e.left}%`, width: `${e.right - e.left}%` }}
          >
            <span className={cn("truncate text-xs font-semibold", e.id === active && "text-primary")}>{e.name}</span>
            <span className="hidden truncate text-[11px] tabular-nums sm:block">{e.from === e.to ? shown(e.from) : `up to ${count(e.to)}`}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/** What the size comes to: the plan, line by line, and the button to get it */
function Receipt({
  plan,
  sized,
  extras,
  yearly,
  paidFrom,
  top,
}: {
  plan?: Plan;
  sized: Size;
  extras: Size;
  yearly: boolean;
  paidFrom?: string;
  top?: Plan;
}) {
  const shell = "relative flex flex-col bg-foreground p-6 text-background sm:p-8";
  const region = { role: "region", "aria-label": "Your plan" } as const;
  if (!plan) {
    return (
      <div className={shell} {...region}>
        <p className="text-xs font-semibold uppercase tracking-[0.14em] text-background/60">Your plan</p>
        <p className="mt-2 text-3xl font-semibold">Custom</p>
        <p className="mt-2 text-sm text-background/70">
          Bigger than {top?.name ?? "our plans"} goes. Tell us your size and we&apos;ll send you a price made for it — with storage, API limits and payment terms to suit you.
        </p>
        <div className="mt-auto pt-8">
          <Link
            href={`/contact?plan=custom&profiles=${sized.profiles}&members=${sized.members}#custom`}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-background text-sm font-semibold text-foreground transition-opacity hover:opacity-90">
            <MessageSquare size={15} /> Talk to us
          </Link>
        </div>
      </div>
    );
  }

  const isFree = plan.monthly === 0;
  const startsFree = isFree || !!paidFrom;
  const price = perMonth(plan, extras, yearly);
  const profilesCost = addonsPeriod(plan, { profiles: extras.profiles, members: 0 }, yearly);
  const membersCost = addonsPeriod(plan, { profiles: 0, members: extras.members }, yearly);
  const query = new URLSearchParams({ plan: plan.id, interval: yearly ? "year" : "month" });
  if (extras.profiles) query.set("profiles", String(extras.profiles));
  if (extras.members) query.set("members", String(extras.members));

  const lines = [
    { label: `${plan.name} — ${count(plan.profiles)} profiles, ${membersText(plan.members).toLowerCase()}`, value: isFree ? "Free" : dollars(yearly ? plan.yearly : plan.monthly) },
    ...(extras.profiles ? [{ label: `+${count(extras.profiles)} profiles`, value: dollars(profilesCost) }] : []),
    ...(extras.members ? [{ label: `+${extras.members} team member${extras.members === 1 ? "" : "s"}`, value: dollars(membersCost) }] : []),
  ];

  return (
    <div className={shell} {...region}>
      <p className="flex items-center justify-between gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-background/60">
        Your plan
        <span className="flex items-center gap-1 normal-case tracking-normal text-background/70">
          <Sparkles size={12} /> picked for your size
        </span>
      </p>
      <p className="mt-2 text-3xl font-semibold">{plan.name}</p>
      <p className="mt-1 text-sm text-background/70">
        {count(sized.profiles)} profiles · {membersText(sized.members).toLowerCase()}
      </p>

      <p className="mt-6 text-5xl font-semibold tabular-nums tracking-tight" aria-live="polite">
        {dollars(price)}
        <span className="text-base font-normal text-background/60"> /month</span>
      </p>
      <p className="mt-1 text-xs text-background/60">
        {isFree ? "free for good, no card needed" : `${perProfile(price / Math.max(sized.profiles, 1))} per profile · billed ${yearly ? "yearly" : "monthly"}`}
      </p>

      {!isFree && (
        <dl className="mt-6 space-y-2 border-t border-background/15 pt-4 text-sm">
          {lines.map((l) => (
            <div key={l.label} className="flex justify-between gap-3">
              <dt className="text-background/70">{l.label}</dt>
              <dd className="shrink-0 tabular-nums">{l.value}</dd>
            </div>
          ))}
          <div className="flex justify-between gap-3 border-t border-dashed border-background/15 pt-2 font-semibold">
            <dt>Every {yearly ? "year" : "month"}</dt>
            <dd className="tabular-nums">{dollars(periodPrice(plan, extras, yearly))}</dd>
          </div>
          {yearly && <p className="text-xs text-background/60">Paying yearly takes {discountOf(plan)}% off.</p>}
        </dl>
      )}

      <div className="mt-auto pt-8">
        <Link
          href={startsFree ? "/signup" : `/account/billing?${query}`}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary text-sm font-semibold text-primary-foreground transition-colors hover:bg-primary-hover"
        >
          {startsFree ? "Start free" : `Get ${plan.name}`} <ArrowRight size={15} />
        </Link>
        {paidFrom && !isFree && <p className="mt-2 text-center text-xs text-background/60">Free until {paidFrom}, then this price.</p>}
      </div>
    </div>
  );
}
