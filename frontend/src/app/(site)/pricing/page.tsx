import type { Metadata } from "next";
import Faq from "@/components/site/Faq";
import { CtaBand, PageHero } from "@/components/site/Section";
import PricingTable from "@/features/site/PricingTable";
import { getPlans } from "@/lib/plans";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Start with five free profiles. Plans for individuals, teams and agencies.",
};

export const revalidate = 300;

const EVERY_PLAN = [
  "DiceCore and DiceFox profiles",
  "Proxy per profile and saved proxy list",
  "Cookie and browser-data import",
  "Groups, tags and bulk actions",
  "Extension center",
  "Local API automation",
  "Roles, group access and audit log (with a team)",
  "Two-step sign-in",
];

const faq = [
  { q: "Can I change plans later?", a: "Yes, any time from your account. Your new plan starts as soon as its invoice is paid." },
  { q: "What happens if I go over my profile limit?", a: "Your existing profiles keep working. You just can't create new ones until you remove some or move to a bigger plan." },
  { q: "Do team members need their own plan?", a: "No. Members work inside your team and use your plan's profiles. They only need a free DiceLogin account to sign in." },
  {
    q: "How do I pay?",
    a: "In crypto: USDT (Tron, BNB Smart Chain or Ethereum), LTC or TRX. Choose a plan in your account, pay to the address or QR code on your invoice, then send us the transaction ID and a screenshot. Your plan starts as soon as we confirm the payment.",
  },
  { q: "Can I get a refund?", a: "See our Refund Policy. If something isn't working for you, contact us first — we'd like to help." },
];

export default async function PricingPage() {
  const plans = await getPlans();
  const rows: { label: string; values: string[] }[] = [
    { label: "Profiles", values: plans.map((p) => p.profiles.toLocaleString("en-US")) },
    { label: "Team members", values: plans.map((p) => (p.members === 0 ? "Just you" : `You + ${p.members}`)) },
    { label: "Support", values: plans.map((p) => (p.features.find((f) => /support|help/i.test(f)) ?? "—")) },
  ];

  return (
    <>
      <PageHero eyebrow="Pricing" title="Simple plans that grow with you" text="Every plan has every feature. Pick the one with enough profiles and seats for your work." />
      <section className="site-container py-16">
        <PricingTable plans={plans} />
      </section>

      <section className="site-container grid gap-10 pb-16 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">Compare plans</h2>
          <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="bg-muted">
                  <th className="px-4 py-3 font-medium text-muted-foreground" />
                  {plans.map((p) => (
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
                        {v}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <h2 className="text-2xl font-semibold text-foreground">Included in every plan</h2>
          <ul className="mt-6 space-y-3 rounded-xl border border-border bg-card p-6 text-sm text-foreground">
            {EVERY_PLAN.map((f) => (
              <li key={f} className="flex gap-2.5">
                <span className="text-primary">✓</span> {f}
              </li>
            ))}
          </ul>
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
