import type { Metadata } from "next";
import Faq from "@/components/site/Faq";
import { CtaBand, PageHero } from "@/components/site/Section";
import LaunchOffer from "@/features/site/LaunchOffer";
import OfferBanner from "@/features/site/OfferBanner";
import { getBanners } from "@/lib/banners";
import PricingTable from "@/features/site/PricingTable";
import { firstPaidDay, lastFreeDay } from "@/lib/launchOffer";
import { getPricing } from "@/lib/plans";
import { dollars } from "@/lib/addons";
import type { Plan } from "@/content/site";
import JsonLd from "@/components/seo/JsonLd";
import { softwareLd } from "@/lib/seo";

export const metadata: Metadata = {
  title: "Antidetect browser pricing",
  description:
    "Free, Pro, Business or Custom: every feature in each. Choose the profiles and team members you need and the price follows.",
};

export const revalidate = 300;

const EVERY_PLAN = [
  "DiceCore and DiceFox profiles",
  "Fingerprint protection (canvas, WebGL, audio, fonts)",
  "Proxy per profile, proxy checker and IP change",
  "Cloud sync and backups of profiles",
  "Cookie and browser-data import",
  "Groups, tags and bulk actions",
  "Extension center",
  "Cloud API, Local API, scripts and no-code flows",
  "Roles, group access and audit log (with a team)",
  "Two-step sign-in and profile PINs",
];

const faq = [
  {
    q: "Is it really free right now?",
    a: "Yes. During the launch offer every account gets unlimited profiles and every feature, with no payment details. When it ends you stay on the Free plan or choose Pro or Business; your profiles stay.",
  },
  {
    q: "Can I change plans later?",
    a: "Yes, any time from your account. Your new plan starts as soon as its invoice is paid.",
  },
  {
    q: "What happens if I go over my profile limit?",
    a: "Your existing profiles keep working. You just can't create new ones until you remove some, add more profiles to your plan, or move to a bigger plan.",
  },
  {
    q: "What if I need more than Business?",
    a: "Talk to us about a Custom plan: more profiles and team members than Business goes to, with storage, API limits and payment terms to suit you.",
  },
  {
    q: "Do team members need their own plan?",
    a: "No. Members work inside your team and use your plan's profiles. They only need a free DiceLogin account to sign in.",
  },
  {
    q: "How do I pay?",
    a: "In crypto — USDT, BTC, LTC and more — through Cryptomus. Choose a plan in your account and pay on Cryptomus's secure page; your plan starts by itself as soon as the payment is confirmed.",
  },
  {
    q: "Can I get a refund?",
    a: "See our Refund Policy. If something isn't working for you, contact us first — we'd like to help.",
  },
];

/** The add-ons answer uses the live prices (the cheapest paid plan's) */
const addonsFaq = (plans: Plan[]) => {
  const a = plans.find((p) => p.monthly > 0 && (p.addons.profilePack > 0 || p.addons.member > 0))?.addons;
  if (!a) return [];
  const parts = [
    a.profilePack > 0 ? `profiles in packs of ${a.profileStep} for ${dollars(a.profilePack)} a month` : "",
    a.member > 0 ? `team members for ${dollars(a.member)} a month each` : "",
  ].filter(Boolean);
  return [
    {
      q: "Can I add profiles or team members without changing plan?",
      a: `Yes. Add ${parts.join(" and ")}. Choose them with your plan, or add them later from your account — then you only pay for the time left until your plan renews.`,
    },
  ];
};

export default async function PricingPage() {
  const [{ plans, launchPromoUntil }, [banner]] = await Promise.all([getPricing(), getBanners("pricing")]);
  // the table's columns: the plans, then Custom (past the biggest plan's maximum)
  const count = (n: number) => n.toLocaleString("en-US");
  const top = plans.filter((p) => p.max?.profiles || p.max?.members).at(-1);
  const columns = [...plans.map((p) => p.name), "Custom"];
  const rows: { label: string; values: string[] }[] = [
    {
      label: "Price",
      values: [
        ...plans.map((p) =>
          p.monthly === 0 ? "Free" : `${p.addons.profilePack > 0 || p.addons.member > 0 ? "From " : ""}${dollars(p.monthly)} / mo`,
        ),
        "Let's talk",
      ],
    },
    {
      label: "Profiles",
      values: [
        ...plans.map((p) => (p.max?.profiles ? `Up to ${count(p.max.profiles)}` : count(p.profiles))),
        top?.max?.profiles ? `More than ${count(top.max.profiles)}` : "Any number",
      ],
    },
    {
      label: "Team members",
      values: [
        ...plans.map((p) =>
          p.max?.members ? `Up to ${p.max.members}` : p.members === 0 ? "Just you" : `You + ${p.members}`,
        ),
        top?.max?.members ? `More than ${top.max.members}` : "Any number",
      ],
    },
    {
      label: "Support",
      values: [...plans.map((p) => p.features.find((f) => /support|help/i.test(f)) ?? "—"), "A person to talk to"],
    },
  ];

  return (
    <>
      <JsonLd data={softwareLd(plans.map((p) => p.monthly))} />
      {/* during the launch offer: the free offer first, then the plans with their prices after it */}
      {launchPromoUntil ? (
        <>
          <PageHero
            eyebrow="Pricing"
            title="Every feature in every plan, for less"
            text={`Free for everyone until ${lastFreeDay(launchPromoUntil)} — then pick the plan that fits your size.`}
          />
          <section className="site-container pt-16">
            {/* the offer's banner if staff set one (Admin → Offer banners), else the offer card */}
            {banner ? <OfferBanner banner={banner} priority /> : <LaunchOffer until={launchPromoUntil} />}
          </section>
          <section className="site-container py-16">
            <div className="mb-10 text-center">
              <h2 className="text-2xl font-semibold text-foreground sm:text-3xl">
                Plans from {firstPaidDay(launchPromoUntil)}
              </h2>
              <p className="mt-2 text-muted-foreground">
                Every feature in each — choose the profiles and team members you need.
              </p>
            </div>
            <PricingTable plans={plans} paidFrom={firstPaidDay(launchPromoUntil)} />
          </section>
        </>
      ) : (
        <>
          <PageHero
            eyebrow="Pricing"
            title="Free, Pro, Business or Custom"
            text="Every feature in each. Choose the profiles and team members you need — the price follows, and we pick the plan that fits. Need more? We'll make you a Custom plan."
          />
          {banner && (
            <section className="site-container pt-16">
              <OfferBanner banner={banner} priority />
            </section>
          )}
          <section className="site-container py-16">
            <PricingTable plans={plans} />
          </section>
        </>
      )}

      <section className="site-container grid gap-10 pb-16 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">
            Compare plans
          </h2>
          <div className="mt-6 overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="bg-muted">
                  <th className="px-4 py-3 font-medium text-muted-foreground" />
                  {columns.map((name) => (
                    <th
                      key={name}
                      className="px-4 py-3 text-center font-semibold text-foreground"
                    >
                      {name}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.label} className="border-t border-border">
                    <td className="px-4 py-3 text-foreground">{r.label}</td>
                    {r.values.map((v, i) => (
                      <td
                        key={i}
                        className="px-4 py-3 text-center text-foreground"
                      >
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
          <h2 className="text-2xl font-semibold text-foreground">
            Included in every plan
          </h2>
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
          <h2 className="text-center text-2xl font-semibold text-foreground">
            Billing questions
          </h2>
          <div className="mt-8">
            <Faq items={[faq[0], ...addonsFaq(plans), ...faq.slice(1)]} />
          </div>
        </div>
      </section>
      <CtaBand />
    </>
  );
}
