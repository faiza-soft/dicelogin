import type { Plan } from "@/content/site";
import type { ApiPlan } from "@/lib/money";

/** Add-ons on top of a plan: extra profiles (whole packs) and extra team members */
export type Extras = { profiles: number; members: number };

export const NO_EXTRAS: Extras = { profiles: 0, members: 0 };
/** the same limits the backend allows */
export const MAX_EXTRA_PROFILES = 100_000;
export const MAX_EXTRA_MEMBERS = 500;

export const sellsProfiles = (p: Plan) => p.addons.profilePack > 0 && p.addons.profileStep > 0;
export const sellsMembers = (p: Plan) => p.addons.member > 0;

/** The most profiles / members a plan can be sized to (its maximum, or the add-on limit) */
export const maxProfilesOf = (p: Plan) => (p.max?.profiles ? p.max.profiles : p.profiles + MAX_EXTRA_PROFILES);
export const maxMembersOf = (p: Plan) => (p.max?.members ? p.max.members : p.members + MAX_EXTRA_MEMBERS);

/** Dollars a month for these add-ons on this plan */
export const addonsMonthly = (p: Plan, e: Extras) =>
  (sellsProfiles(p) ? Math.ceil(e.profiles / p.addons.profileStep) * p.addons.profilePack : 0) + (sellsMembers(p) ? e.members * p.addons.member : 0);

/** Dollars for one billing period: the plan plus its add-ons (a year costs 10 months) */
export const periodPrice = (p: Plan, e: Extras, yearly: boolean) => (yearly ? p.yearly + addonsMonthly(p, e) * 10 : p.monthly + addonsMonthly(p, e));

/** What it comes to per month (yearly: the year's price over 12 months) */
export const perMonth = (p: Plan, e: Extras, yearly: boolean) => Math.round((yearly ? periodPrice(p, e, true) / 12 : periodPrice(p, e, false)) * 100) / 100;

/** A plan as the API sends it (cents) → the shape the prices above use (dollars) */
export const fromApi = (p: ApiPlan): Plan => ({
  id: p.id,
  name: p.name,
  description: p.description,
  monthly: p.priceMonthly / 100,
  yearly: p.priceYearly / 100,
  profiles: p.profileLimit,
  members: p.memberLimit,
  addons: { profileStep: p.addonProfileStep, profilePack: p.addonProfilePrice / 100, member: p.addonMemberPrice / 100 },
  max: { profiles: p.maxProfiles ?? 0, members: p.maxMembers ?? 0 },
  highlight: p.highlight,
  features: p.features,
});

/** $5, $12.50 */
export const dollars = (n: number) => `$${n % 1 ? n.toFixed(2) : n.toLocaleString("en-US")}`;
