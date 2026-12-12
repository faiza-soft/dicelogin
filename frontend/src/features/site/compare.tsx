import Link from "next/link";
import { CHECKED_ON, ROWS, type Competitor, type RowId } from "@/content/compare";
import type { Plan } from "@/content/site";
import type { Pricing } from "@/lib/plans";
import { lastFreeDay } from "@/lib/launchOffer";

const money = (n: number) => `$${Number.isInteger(n) ? n : n.toFixed(2)}`;
const count = (n: number) => n.toLocaleString("en-US");

/** What a plan costs a month sized to this many profiles (with profile packs), or null when it can't grow that far */
const sizedPrice = (p: Plan, profiles: number) => {
  if (profiles <= p.profiles) return p.monthly;
  if (!(p.addons.profilePack > 0 && p.addons.profileStep > 0)) return null;
  if (p.max?.profiles && profiles > p.max.profiles) return null;
  return p.monthly + Math.ceil((profiles - p.profiles) / p.addons.profileStep) * p.addons.profilePack;
};

/** The cheapest plan line for this many profiles: "$10/month — Business sized to 300 profiles" */
const sizeLine = (plans: Plan[], profiles: number) => {
  const best = plans
    .map((p) => ({ p, price: sizedPrice(p, profiles) }))
    .filter((x): x is { p: Plan; price: number } => x.price !== null)
    .sort((a, b) => a.price - b.price)[0];
  if (!best) return "Custom plan — talk to us";
  return profiles <= best.p.profiles
    ? `${money(best.price)}/month — ${best.p.name}: ${count(best.p.profiles)} profiles`
    : `${money(best.price)}/month — ${best.p.name} sized to ${count(profiles)} profiles`;
};

/** DiceLogin's side of the table, from the live plans (so it follows price changes in Admin) */
export function diceFacts({ plans, launchPromoUntil }: Pricing): Record<RowId, string> {
  const paid = plans.filter((p) => p.monthly > 0).sort((a, b) => a.monthly - b.monthly);
  const cheapest = paid[0];
  const free = plans.find((p) => p.monthly === 0 && p.profiles > 0);
  const withMembers = paid.find((p) => p.addons.member > 0);
  return {
    free: launchPromoUntil
      ? `Everything free, unlimited profiles, until ${lastFreeDay(launchPromoUntil)}`
      : free
        ? `${count(free.profiles)} profiles with every feature, free for good`
        : "No free plan",
    entry: cheapest ? `${money(cheapest.monthly)}/month — ${cheapest.name}: ${count(cheapest.profiles)} profiles` : "Custom plan — talk to us",
    p300: sizeLine(paid, 300),
    p1000: sizeLine(paid, 1000),
    team: withMembers
      ? `${money(withMembers.addons.member)}/month each${withMembers.max?.members ? `, up to ${withMembers.max.members} on ${withMembers.name}` : ""}; more with a Custom plan`
      : "Custom plan — talk to us",
    engines: "DiceCore (Chromium) and DiceFox (Firefox)",
    systems: "Windows 10/11, macOS 12+ (Apple silicon and Intel), Linux",
    automation: "Cloud API (up to 300 requests a minute) with webhooks; Local API with Puppeteer, Playwright and Selenium; no-code flows — in every plan",
    extras: "Cloud sync and backups, profile PINs, roles and an audit log",
  };
}

/** DiceLogin next to one or more other products */
export function CompareTable({ dice, others }: { dice: Record<RowId, string>; others: Competitor[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border bg-card">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead>
          <tr className="border-b border-border">
            <th scope="col" className="w-40 px-4 py-3 font-medium text-muted-foreground">
              <span className="sr-only">What</span>
            </th>
            <th scope="col" className="px-4 py-3 font-semibold text-primary">
              DiceLogin
            </th>
            {others.map((o) => (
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
                {r.label}
              </th>
              <td className="bg-primary/5 px-4 py-3 text-foreground">{dice[r.id]}</td>
              {others.map((o) => (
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
export function CompareSources({ others }: { others: Competitor[] }) {
  return (
    <p className="text-xs leading-5 text-muted-foreground">
      Details of other products are taken from their own pricing pages on {CHECKED_ON} (
      {others.map((o, i) => (
        <span key={o.slug}>
          {i > 0 && ", "}
          <a href={o.pricingUrl} rel="nofollow noopener" target="_blank" className="underline hover:text-foreground">
            {o.name}
          </a>
        </span>
      ))}
      ). Prices are monthly, in US dollars, before any yearly discount, and they change — check each site before you decide.{" "}
      {others.map((o) => o.name).join(", ")} {others.length > 1 ? "are trademarks of their owners" : "is a trademark of its owner"}; DiceLogin
      isn&apos;t connected with {others.length > 1 ? "them" : "it"}. Spotted something out of date?{" "}
      <Link href="/contact" className="underline hover:text-foreground">
        Tell us
      </Link>
      .
    </p>
  );
}
