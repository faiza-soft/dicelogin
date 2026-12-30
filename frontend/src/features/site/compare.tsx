import Link from "next/link";
import { CHECKED_ON, ROWS, type Competitor, type RowId } from "@/content/compare";
import type { Plan } from "@/content/site";
import type { Pricing } from "@/lib/plans";
import { lastFreeDay } from "@/lib/launchOffer";
import { localHref, type Locale } from "@/i18n/config";
import { count, day, fmt, plural } from "@/i18n/format";
import { COMPARE_PAGE } from "@/i18n/pages/compare";

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;

/** What a plan costs a month sized to this many profiles (with profile packs), or null when it can't grow that far */
const sizedPrice = (p: Plan, profiles: number) => {
  if (profiles <= p.profiles) return p.monthly;
  if (!(p.addons.profilePack > 0 && p.addons.profileStep > 0)) return null;
  if (p.max?.profiles && profiles > p.max.profiles) return null;
  return p.monthly + Math.ceil((profiles - p.profiles) / p.addons.profileStep) * p.addons.profilePack;
};

/** The lowest monthly price for this many profiles and team members on the live plans ("$27"), or null when no plan grows that far */
export function priceFor({ plans }: Pricing, profiles: number, members: number): string | null {
  const prices = plans
    .filter((p) => p.monthly > 0)
    .map((p) => {
      const price = sizedPrice(p, profiles);
      const extra = Math.max(0, members - p.members);
      if (price === null || (extra > 0 && (p.addons.member <= 0 || (p.max?.members && members > p.max.members)))) return null;
      return price + extra * p.addons.member;
    })
    .filter((x): x is number => x !== null);
  return prices.length ? money(Math.min(...prices)) : null;
}

/** A competitor's words in this language */
export const competitorIn = (c: Competitor, lang: Locale) => ({ ...c, ...(COMPARE_PAGE[lang].competitors[c.slug] ?? COMPARE_PAGE.en.competitors[c.slug]) });

/** DiceLogin's side of the table, from the live plans (so it follows price changes in Admin) */
export function diceFacts({ plans, launchPromoUntil }: Pricing, lang: Locale = "en"): Record<RowId, string> {
  const t = COMPARE_PAGE[lang].dice;
  const profiles = (n: number) => plural(t.profiles, n, lang);
  /** The cheapest plan line for this many profiles: "$10/month — Business sized to 300 profiles" */
  const sizeLine = (list: Plan[], n: number) => {
    const best = list
      .map((p) => ({ p, price: sizedPrice(p, n) }))
      .filter((x): x is { p: Plan; price: number } => x.price !== null)
      .sort((a, b) => a.price - b.price)[0];
    if (!best) return t.custom;
    return n <= best.p.profiles
      ? fmt(t.planLine, { price: money(best.price), plan: best.p.name, profiles: profiles(best.p.profiles) })
      : fmt(t.sizedLine, { price: money(best.price), plan: best.p.name, profiles: profiles(n) });
  };
  const paid = plans.filter((p) => p.monthly > 0).sort((a, b) => a.monthly - b.monthly);
  const cheapest = paid[0];
  const free = plans.find((p) => p.monthly === 0 && p.profiles > 0);
  const withMembers = paid.find((p) => p.addons.member > 0);
  return {
    free: launchPromoUntil ? fmt(t.freeUntil, { date: lastFreeDay(launchPromoUntil, lang) }) : free ? plural(t.freeForGood, free.profiles, lang) : t.noFree,
    entry: cheapest ? fmt(t.planLine, { price: money(cheapest.monthly), plan: cheapest.name, profiles: profiles(cheapest.profiles) }) : t.custom,
    p300: sizeLine(paid, 300),
    p1000: sizeLine(paid, 1000),
    team: withMembers
      ? fmt(t.team, { price: money(withMembers.addons.member) }) +
        (withMembers.max?.members ? fmt(t.teamMax, { n: count(withMembers.max.members, lang), plan: withMembers.name }) : "") +
        t.teamMore
      : t.custom,
    engines: t.engines,
    systems: t.systems,
    automation: t.automation,
    extras: t.extras,
  };
}

/** DiceLogin next to one or more other products */
export function CompareTable({ dice, others, lang = "en" }: { dice: Record<RowId, string>; others: Competitor[]; lang?: Locale }) {
  const t = COMPARE_PAGE[lang];
  const facts = others.map((o) => competitorIn(o, lang));
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="w-40 px-4 py-3 font-medium text-muted-foreground">
              <span className="sr-only">{t.what}</span>
            </th>
            <th scope="col" className="px-4 py-3 font-semibold text-primary">
              DiceLogin
            </th>
            {facts.map((o) => (
              <th key={o.slug} scope="col" className="px-4 py-3 font-semibold text-foreground">
                {o.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {ROWS.map((r) => (
            <tr key={r.id} className="align-top">
              <th scope="row" className="px-4 py-3 font-medium text-foreground">
                {t.rows[r.id]}
              </th>
              <td className="bg-primary/5 px-4 py-3 text-foreground">{dice[r.id]}</td>
              {facts.map((o) => (
                <td key={o.slug} className="px-4 py-3 text-muted-foreground">
                  {o.facts[r.id]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Where the other products' details come from */
export function CompareSources({ others, lang = "en" }: { others: Competitor[]; lang?: Locale }) {
  const t = COMPARE_PAGE[lang];
  const names = others.map((o) => o.name).join(", ");
  return (
    <p className="text-xs leading-5 text-muted-foreground">
      {fmt(t.sourcesBefore, { date: day(new Date(`${CHECKED_ON}T00:00:00Z`), lang) })}
      {others.map((o, i) => (
        <span key={o.slug}>
          {i > 0 && ", "}
          <a href={o.pricingUrl} rel="nofollow noopener" target="_blank" className="underline hover:text-foreground">
            {o.name}
          </a>
        </span>
      ))}
      {t.sourcesAfter} {fmt(others.length > 1 ? t.trademarkMany : t.trademarkOne, { names })} {t.outdated}{" "}
      <Link href={localHref(lang, "/contact")} className="underline hover:text-foreground">
        {t.tellUs}
      </Link>
      {t.tellUsAfter}
    </p>
  );
}
