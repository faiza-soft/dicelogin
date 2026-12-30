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
import type { Locale } from "@/i18n/config";
import { count as countIn, fmt } from "@/i18n/format";
import { messages } from "@/i18n/messages";
import { PRICING_PAGE, type PricingWords } from "@/i18n/pages/pricing";
import { planFeature } from "@/i18n/planFeature";

/** The add-ons answer uses the live prices (the cheapest paid plan's) */
const addonsFaq = (plans: Plan[], t: PricingWords) => {
  const a = plans.find((p) => p.monthly > 0 && (p.addons.profilePack > 0 || p.addons.member > 0))?.addons;
  if (!a) return [];
  const parts = [
    a.profilePack > 0 ? fmt(t.addonsProfiles, { n: a.profileStep, price: dollars(a.profilePack) }) : "",
    a.member > 0 ? fmt(t.addonsMembers, { price: dollars(a.member) }) : "",
  ].filter(Boolean);
  return [
    {
      q: t.addonsQ,
      a: fmt(t.addonsA, { parts: parts.join(t.and) }),
    },
  ];
};

/** The pricing page in any of the website's languages */
export default async function PricingPage({ lang }: { lang: Locale }) {
  const [{ plans, launchPromoUntil }, [banner]] = await Promise.all([getPricing(), getBanners("pricing")]);
  const t = PRICING_PAGE[lang];
  const table = messages(lang).pricingTable;
  // "Is it really free right now?" is only true during the launch offer
  const free = plans.find((p) => p.monthly === 0);
  const freeFaq = launchPromoUntil ? [t.faq[0]] : free ? [{ q: t.faqFree.q, a: fmt(t.faqFree.a, { n: countIn(free.profiles, lang) }) }] : [];
  // the table's columns: the plans, then Custom (past the biggest plan's maximum)
  const count = (n: number) => countIn(n, lang);
  const top = plans.filter((p) => p.max?.profiles || p.max?.members).at(-1);
  const columns = [...plans.map((p) => p.name), table.custom];
  const rows: { label: string; values: string[] }[] = [
    {
      label: t.price,
      values: [
        ...plans.map((p) =>
          p.monthly === 0 ? t.free : fmt(p.addons.profilePack > 0 || p.addons.member > 0 ? t.fromPrice : t.pricePerMonth, { price: dollars(p.monthly) }),
        ),
        t.letsTalk,
      ],
    },
    {
      label: t.profiles,
      values: [
        ...plans.map((p) => (p.max?.profiles ? fmt(t.upTo, { n: count(p.max.profiles) }) : count(p.profiles))),
        top?.max?.profiles ? fmt(t.moreThan, { n: count(top.max.profiles) }) : t.anyNumber,
      ],
    },
    {
      label: t.teamMembers,
      values: [
        ...plans.map((p) =>
          p.max?.members ? fmt(t.upTo, { n: p.max.members }) : p.members === 0 ? t.justYou : fmt(t.youPlus, { n: p.members }),
        ),
        top?.max?.members ? fmt(t.moreThan, { n: top.max.members }) : t.anyNumber,
      ],
    },
    {
      label: t.support,
      values: [...plans.map((p) => {
        const line = p.features.find((f) => /support|help/i.test(f));
        return line ? planFeature(line, table, lang) : "—";
      }), t.aPerson],
    },
  ];

  return (
    <>
      <JsonLd data={softwareLd(plans.map((p) => p.monthly))} />
      {/* during the launch offer: the free offer first, then the plans with their prices after it */}
      {launchPromoUntil ? (
        <>
          <PageHero
            eyebrow={t.eyebrow}
            title={t.promoTitle}
            text={fmt(t.promoText, { date: lastFreeDay(launchPromoUntil, lang) })}
          />
          <section className="site-container pt-16">
            {/* the offer's banner if staff set one (Admin → Offer banners), else the offer card */}
            {banner ? <OfferBanner banner={banner} priority /> : <LaunchOffer until={launchPromoUntil} lang={lang} />}
          </section>
          <section className="site-container py-16">
            <div className="mb-10 text-center">
              <h2 className="text-2xl font-semibold text-foreground sm:text-3xl">
                {fmt(t.plansFrom, { date: firstPaidDay(launchPromoUntil, lang) })}
              </h2>
              <p className="mt-2 text-muted-foreground">{t.plansFromText}</p>
            </div>
            <PricingTable plans={plans} paidFrom={firstPaidDay(launchPromoUntil, lang)} t={table} lang={lang} />
          </section>
        </>
      ) : (
        <>
          <PageHero
            eyebrow={t.eyebrow}
            title={t.heroTitle}
            text={t.heroText}
          />
          {banner && (
            <section className="site-container pt-16">
              <OfferBanner banner={banner} priority />
            </section>
          )}
          <section className="site-container py-16">
            <PricingTable plans={plans} t={table} lang={lang} />
          </section>
        </>
      )}

      <section className="site-container grid gap-10 pb-16 lg:grid-cols-[1.3fr_1fr]">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">
            {t.compare}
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
            {t.everyPlanTitle}
          </h2>
          <ul className="mt-6 space-y-3 rounded-xl border border-border bg-card p-6 text-sm text-foreground">
            {t.everyPlan.map((f) => (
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
            {t.billingQuestions}
          </h2>
          <div className="mt-8">
            <Faq items={[...freeFaq, ...addonsFaq(plans, t), ...t.faq.slice(1)]} />
          </div>
        </div>
      </section>
      <CtaBand lang={lang} />
    </>
  );
}
