import "server-only";
import { PLANS, type Plan } from "@/content/site";
import { API_URL } from "./api";
import type { ApiPlan } from "./money";

export type Pricing = {
  plans: Plan[];
  /** the launch offer: everything free until then (ISO), or null */
  launchPromoUntil: string | null;
};

/** Live plans and the launch offer from the backend (refreshed every 5 minutes); content/site.ts if it can't be reached */
export async function getPricing(): Promise<Pricing> {
  try {
    const res = await fetch(`${API_URL.replace(/\/$/, "")}/public/plans`, { next: { revalidate: 300 } });
    if (!res.ok) throw new Error(String(res.status));
    const { plans, launchPromoUntil } = (await res.json()) as { plans: ApiPlan[]; launchPromoUntil?: string | null };
    if (!plans?.length) throw new Error("no plans");
    return {
      launchPromoUntil: launchPromoUntil ?? null,
      plans: plans.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        monthly: p.priceMonthly / 100,
        yearly: p.priceYearly / 100,
        profiles: p.profileLimit,
        members: p.memberLimit,
        highlight: p.highlight,
        features: p.features,
      })),
    };
  } catch {
    return { plans: PLANS, launchPromoUntil: null };
  }
}

/** "31 December 2026" — the last free day (the offer ends at the start of the next one, UTC) */
export const lastFreeDay = (until: string) =>
  new Date(new Date(until).getTime() - 1).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
