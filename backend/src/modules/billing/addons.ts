// Add-ons inside a plan (like AdsPower): more profiles, sold in packs, and more team members, both priced
// per month. A year of add-ons is twelve months less the yearly discount (Admin → Plans, 30% unless changed), like
// the plans. Pure functions — billing.service passes the discount in.

export type Interval = "month" | "year";
export type Extras = { profiles: number; members: number };

export type AddonPrices = {
  addonProfileStep: number;
  /** cents a month for one pack of `addonProfileStep` profiles; 0 = no extra profiles on this plan */
  addonProfilePrice: number;
  /** cents a month for one extra team member; 0 = no extra members on this plan */
  addonMemberPrice: number;
};

/** what the plan includes and the most it grows to with add-ons (0 = no limit) */
export type PlanSize = { profileLimit: number; memberLimit: number; maxProfiles: number; maxMembers: number };

/** the yearly discount when none is set (Admin → Plans) */
export const DEFAULT_YEARLY_DISCOUNT = 30;
/** what a year costs, in months: twelve less the yearly discount (30% → 8.4) */
export const yearMonths = (discountPercent = DEFAULT_YEARLY_DISCOUNT) => (12 * (100 - discountPercent)) / 100;

export const MAX_EXTRA_PROFILES = 100_000;
export const MAX_EXTRA_MEMBERS = 500;

export const NO_EXTRAS: Extras = { profiles: 0, members: 0 };

/** Why these add-ons can't be bought on this plan, or null when they can */
export const extrasProblem = (plan: AddonPrices & Partial<PlanSize> & { name: string }, extras: Extras): string | null => {
  const { profiles, members } = extras;
  if (!Number.isInteger(profiles) || !Number.isInteger(members) || profiles < 0 || members < 0) return "Choose how many profiles and members to add.";
  if (profiles > 0 && (plan.addonProfilePrice <= 0 || plan.addonProfileStep <= 0)) return `Extra profiles can't be added to the ${plan.name} plan.`;
  if (members > 0 && plan.addonMemberPrice <= 0) return `Extra team members can't be added to the ${plan.name} plan.`;
  if (profiles % Math.max(1, plan.addonProfileStep)) return `Extra profiles come in packs of ${plan.addonProfileStep}.`;
  if (profiles > MAX_EXTRA_PROFILES) return `At most ${MAX_EXTRA_PROFILES.toLocaleString("en-US")} extra profiles — talk to us for more.`;
  if (members > MAX_EXTRA_MEMBERS) return `At most ${MAX_EXTRA_MEMBERS} extra team members — talk to us for more.`;
  if (plan.maxProfiles && (plan.profileLimit ?? 0) + profiles > plan.maxProfiles)
    return `${plan.name} goes up to ${plan.maxProfiles.toLocaleString("en-US")} profiles — talk to us about a Custom plan for more.`;
  if (plan.maxMembers && (plan.memberLimit ?? 0) + members > plan.maxMembers)
    return `${plan.name} goes up to ${plan.maxMembers} team members — talk to us about a Custom plan for more.`;
  return null;
};

/** What the add-ons cost for one period, in cents */
export const addonsPrice = (plan: AddonPrices, interval: Interval, extras: Extras, monthsInYear = yearMonths()) => {
  const packs = plan.addonProfileStep > 0 ? Math.ceil(extras.profiles / plan.addonProfileStep) : 0;
  const monthly = packs * plan.addonProfilePrice + extras.members * plan.addonMemberPrice;
  return interval === "year" ? Math.round(monthly * monthsInYear) : monthly;
};

const DAY = 86_400_000;

/**
 * Adding add-ons before the paid period ends: the difference for the time that is left (a month counts as
 * 30 days, a year as 365), rounded up to the cent. A period that was renewed early can run longer than one
 * month or year — the time left is what counts. Nothing to pay when nothing grows.
 */
export const proratedUpgrade = (plan: AddonPrices, interval: Interval, from: Extras, to: Extras, periodEnd: Date, now = new Date(), monthsInYear = yearMonths()) => {
  const diff = addonsPrice(plan, interval, to, monthsInYear) - addonsPrice(plan, interval, from, monthsInYear);
  const left = periodEnd.getTime() - now.getTime();
  if (diff <= 0 || left <= 0) return 0;
  return Math.ceil((diff * left) / ((interval === "year" ? 365 : 30) * DAY));
};

/** "DiceLogin Pro + 40 profiles + 2 members" */
export const describeSize = (planName: string, extras: Extras) =>
  [
    `DiceLogin ${planName}`,
    extras.profiles > 0 ? `+ ${extras.profiles.toLocaleString("en-US")} profiles` : "",
    extras.members > 0 ? `+ ${extras.members} member${extras.members === 1 ? "" : "s"}` : "",
  ]
    .filter(Boolean)
    .join(" ");
