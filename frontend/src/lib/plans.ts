import "server-only";
import { PLANS, type Plan } from "@/content/site";
import { API_URL } from "./api";
import type { ApiPlan } from "./money";

/** Live plans from the backend (refreshed every 5 minutes); the copy in content/site.ts if it can't be reached */
export async function getPlans(): Promise<Plan[]> {
  try {
    const res = await fetch(`${API_URL.replace(/\/$/, "")}/public/plans`, { next: { revalidate: 300 } });
    if (!res.ok) throw new Error(String(res.status));
    const { plans } = (await res.json()) as { plans: ApiPlan[] };
    if (!plans?.length) throw new Error("no plans");
    return plans.map((p) => ({
      id: p.id,
      name: p.name,
      description: p.description,
      monthly: p.priceMonthly / 100,
      yearly: p.priceYearly / 100,
      profiles: p.profileLimit,
      members: p.memberLimit,
      highlight: p.highlight,
      features: p.features,
    }));
  } catch {
    return PLANS;
  }
}
