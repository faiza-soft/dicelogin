import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check, Minus } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import Faq from "@/components/site/Faq";
import { CtaBand, PageHero } from "@/components/site/Section";
import { COMPETITORS } from "@/content/compare";
import { CompareSources, CompareTable, competitorIn, diceFacts, priceFor } from "@/features/site/compare";
import { lastFreeDay } from "@/lib/launchOffer";
import { getPricing } from "@/lib/plans";
import { breadcrumbLd } from "@/lib/seo";
import { localHref, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/format";
import { COMPARE_PAGE } from "@/i18n/pages/compare";

/** The title and description of a comparison page, for its metadata */
export const compareMeta = (lang: Locale, slug: string) => {
  const c = COMPETITORS.find((x) => x.slug === slug);
  if (!c) return undefined;
  const t = COMPARE_PAGE[lang];
  const { summary } = competitorIn(c, lang);
  return {
    title: fmt(t.metaTitle, { name: c.name, a: /^[AEIOU]/.test(c.name) ? "an" : "a" }),
    description: fmt(t.metaDescription, { summary }),
  };
};

/** All the products side by side (/compare) */
export async function CompareHub({ lang }: { lang: Locale }) {
  const t = COMPARE_PAGE[lang];
  const dice = diceFacts(await getPricing(), lang);
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: t.eyebrow, path: localHref(lang, "/compare") }])} />
      <PageHero eyebrow={t.eyebrow} title={t.hubHeroTitle} text={t.hubHeroText} />
      <section className="site-container py-16">
        <CompareTable dice={dice} others={COMPETITORS} lang={lang} />
        <div className="mt-4 max-w-4xl">
          <CompareSources others={COMPETITORS} lang={lang} />
        </div>
      </section>
      <section className="site-container grid gap-5 pb-8 md:grid-cols-3">
        {COMPETITORS.map((c) => competitorIn(c, lang)).map((c) => (
          <Link key={c.slug} href={localHref(lang, `/compare/${c.slug}`)} className="group rounded-xl border border-border bg-card p-6 hover:border-primary/40">
            <h2 className="font-semibold text-foreground">DiceLogin vs {c.name}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{c.summary}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
              {t.readComparison} <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </section>
      <CtaBand lang={lang} />
    </>
  );
}

/** DiceLogin next to one product (/compare/[slug]) */
export async function ComparePage({ lang, slug }: { lang: Locale; slug: string }) {
  const t = COMPARE_PAGE[lang];
  const found = COMPETITORS.find((x) => x.slug === slug);
  if (!found) notFound();
  const c = competitorIn(found, lang);
  const pricing = await getPricing();
  const dice = diceFacts(pricing, lang);
  const others = COMPETITORS.filter((x) => x.slug !== slug);
  /** "300 profiles and 3 members for {price}" follows the live price; the line is left out when no plan reaches 300 */
  const price300 = priceFor(pricing, 300, 3);
  const better = c.weDoBetter.flatMap((line) => (!line.includes("{price}") ? [line] : price300 ? [fmt(line, { price: price300 })] : []));
  const at = (href: string) => localHref(lang, href);

  const faq = [
    { q: fmt(t.faqGoodQ, { name: c.name }), a: fmt(t.faqGoodA, { name: c.name, fitIf: c.fitIf }) },
    { q: fmt(t.faqMoveQ, { name: c.name }), a: t.faqMoveA },
    {
      q: t.faqTrialQ,
      a: pricing.launchPromoUntil ? fmt(t.faqTrialPromo, { date: lastFreeDay(pricing.launchPromoUntil, lang) }) : t.faqTrialNoPromo,
    },
  ];

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: t.eyebrow, path: at("/compare") },
          { name: `DiceLogin vs ${c.name}`, path: at(`/compare/${slug}`) },
        ])}
      />
      <PageHero eyebrow={t.eyebrow} title={`DiceLogin vs ${c.name}`} text={c.summary}>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="btn-primary btn-lg">
            {t.tryFree}
          </Link>
          <Link href={at("/pricing")} className="btn-secondary btn-lg">
            {t.seePricing}
          </Link>
        </div>
      </PageHero>

      <section className="site-container max-w-5xl py-16">
        <h2 className="text-2xl font-semibold text-foreground">{t.sideBySide}</h2>
        <div className="mt-6">
          <CompareTable dice={dice} others={[found]} lang={lang} />
        </div>
        <div className="mt-4">
          <CompareSources others={[found]} lang={lang} />
        </div>
      </section>

      <section className="site-container grid max-w-5xl gap-6 pb-16 md:grid-cols-2">
        <div className="rounded-xl border border-primary/30 bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">{t.chooseUs}</h2>
          <ul className="mt-4 space-y-3">
            {better.map((line) => (
              <li key={line} className="flex gap-3 text-sm text-foreground">
                <Check size={17} className="mt-0.5 shrink-0 text-primary" />
                {line}
              </li>
            ))}
          </ul>
        </div>
        <div className="rounded-xl border border-border bg-card p-6">
          <h2 className="text-lg font-semibold text-foreground">{fmt(t.chooseThem, { name: c.name })}</h2>
          <ul className="mt-4 space-y-3">
            {c.theyDoBetter.map((line) => (
              <li key={line} className="flex gap-3 text-sm text-muted-foreground">
                <Minus size={17} className="mt-0.5 shrink-0" />
                {line}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="site-container max-w-3xl pb-8">
        <h2 className="text-2xl font-semibold text-foreground">{t.questions}</h2>
        <div className="mt-6">
          <Faq items={faq} />
        </div>
        <p className="mt-8 text-sm text-muted-foreground">
          {t.alsoCompare}{" "}
          {others.map((o, i) => (
            <span key={o.slug}>
              {i > 0 && " · "}
              <Link href={at(`/compare/${o.slug}`)} className="font-medium text-primary hover:underline">
                DiceLogin vs {o.name}
              </Link>
            </span>
          ))}{" "}
          ·{" "}
          <Link href={at("/compare")} className="font-medium text-primary hover:underline">
            {t.allAtOnce}
          </Link>
        </p>
      </section>
      <CtaBand lang={lang} title={fmt(t.ctaTitle, { name: c.name })} text={t.ctaText} />
    </>
  );
}
