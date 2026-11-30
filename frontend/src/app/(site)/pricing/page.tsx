import type { Metadata } from "next";
import Faq from "@/components/site/Faq";
import { CtaBand, PageHero } from "@/components/site/Section";
import PricingTable from "@/features/site/PricingTable";
import { PLANS } from "@/content/site";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Start with five free profiles. Plans for individuals, teams and agencies.",
};

const rows: { label: string; values: (string | boolean)[] }[] = [
  { label: "Profiles", values: PLANS.map((p) => p.profiles.toLocaleString("en-US")) },
  { label: "Team members", values: PLANS.map((p) => (p.members === 1 ? "Just you" : String(p.members))) },
  { label: "DiceCore and DiceFox", values: [true, true, true, true] },
  { label: "Proxy per profile", values: [true, true, true, true] },
  { label: "Cookie and browser-data import", values: [true, true, true, true] },
  { label: "Saved proxy list", values: [false, true, true, true] },
  { label: "Extension center", values: [false, true, true, true] },
  { label: "Local API automation", values: [false, true, true, true] },
  { label: "Roles and group access", values: [false, false, true, true] },
  { label: "Audit log", values: [false, false, true, true] },
  { label: "Priority support", values: [false, false, false, true] },
];

const faq = [
  { q: "Can I change plans later?", a: "Yes, any time from your account. Moving up takes effect right away; moving down applies from the next billing period." },
  { q: "What happens if I go over my profile limit?", a: "Your existing profiles keep working. You just can't create new ones until you remove some or move to a bigger plan." },
  { q: "Do team members need their own plan?", a: "No. Members work inside your team and use your plan's profiles. They only need a free DiceLogin account to sign in." },
  { q: "Can I get a refund?", a: "See our Refund Policy. If something isn't working for you, contact us first — we'd like to help." },
];

export default function PricingPage() {
  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple plans that grow with you" text="Start with five free profiles. Upgrade when you need more profiles or your team." />
      <section className="site-container py-16">
        <PricingTable plans={PLANS} />
      </section>

      <section className="site-container pb-16">
        <h2 className="text-2xl font-semibold text-foreground">Compare plans</h2>
        <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead>
              <tr className="bg-muted">
                <th className="px-4 py-3 font-medium text-muted-foreground">Feature</th>
                {PLANS.map((p) => (
                  <th key={p.id} className="px-4 py-3 text-center font-semibold text-foreground">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.label} className="border-t border-border">
                  <td className="px-4 py-3 text-foreground">{r.label}</td>
                  {r.values.map((v, i) => (
                    <td key={i} className="px-4 py-3 text-center text-foreground">
                      {v === true ? <span className="text-primary">✓</span> : v === false ? <span className="text-subtle-foreground">—</span> : v}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="border-t border-border bg-card py-16">
        <div className="site-container max-w-3xl">
          <h2 className="text-center text-2xl font-semibold text-foreground">Billing questions</h2>
          <div className="mt-8">
            <Faq items={faq} />
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
