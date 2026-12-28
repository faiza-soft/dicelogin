import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import Picture from "@/components/site/Picture";
import ThemedImage from "@/components/site/ThemedImage";
import Faq from "@/components/site/Faq";
import SiteIcon from "@/components/site/SiteIcon";
import { CtaBand, SectionTitle } from "@/components/site/Section";
import { FEATURES, USE_CASES } from "@/content/site";
import OfferBanner from "@/features/site/OfferBanner";
import { getBanners } from "@/lib/banners";
import LaunchOffer from "@/features/site/LaunchOffer";
import PricingTable from "@/features/site/PricingTable";
import { highlight } from "@/lib/highlight";
import { firstPaidDay, lastFreeDay } from "@/lib/launchOffer";
import { getPricing } from "@/lib/plans";
import JsonLd from "@/components/seo/JsonLd";
import { softwareLd } from "@/lib/seo";
import { localHref, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/format";
import { messages } from "@/i18n/messages";

const STEP_IMAGES = ["/images/how-install.jpg", "/images/how-create.jpg", "/images/how-open.jpg"];

const snippet = `const res = await fetch("http://127.0.0.1:17900/api/v1/browser/start", {
  method: "POST",
  headers: { Authorization: \`Bearer \${KEY}\`, "Content-Type": "application/json" },
  body: JSON.stringify({ profile_id: "PROFILE_ID" }),
});
const { data } = await res.json();
const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint });`;

/** The home page in any of the website's languages (English at /, the others at /ru, /zh …) */
export default async function HomePage({ lang }: { lang: Locale }) {
  const [{ plans, launchPromoUntil }, [banner]] = await Promise.all([getPricing(), getBanners("home")]);
  const all = messages(lang);
  const t = all.home;
  const at = (href: string) => localHref(lang, href);
  // Chinese has no spaces between words
  const gap = lang === "zh" ? "" : " ";
  const steps = t.steps.map((s, i) => ({ ...s, n: String(i + 1), image: STEP_IMAGES[i] }));
  return (
    <>
      <JsonLd data={softwareLd(plans.map((p) => p.monthly))} />
      {/* the offer banner staff set (Admin → Offer banners), while it runs */}
      {banner && (
        <section className="site-container pt-6 sm:pt-8">
          <OfferBanner banner={banner} priority />
        </section>
      )}
      {/* Hero */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="bg-pips mask-fade pointer-events-none absolute inset-0"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -top-40 left-1/2 size-[640px] -translate-x-1/2 rounded-full bg-primary/[0.08] blur-3xl"
        />
        <div className="site-container relative pb-16 pt-16 text-center sm:pt-24">
          <Link
            href={at("/features/automation")}
            className="inline-flex items-center gap-2 rounded-full border border-border bg-card px-3 py-1 text-xs font-medium text-muted-foreground hover:text-foreground"
          >
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-primary">
              {t.badgeNew}
            </span>
            {launchPromoUntil ? fmt(t.badgeFree, { date: lastFreeDay(launchPromoUntil, lang) }) : t.badgeApi}{" "}
            <ArrowRight size={12} />
          </Link>
          <h1 className="mx-auto mt-6 max-w-4xl text-4xl font-semibold leading-[1.1] text-foreground sm:text-6xl">
            {t.heroTitleA}
            {gap}
            <span className="text-primary">{t.heroTitleB}</span>
            {t.heroTitleC && gap}
            {t.heroTitleC}
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            {t.heroText}
          </p>
          <div className="mt-9 flex flex-wrap justify-center gap-3">
            <Link href="/signup" className="btn-primary btn-lg">
              {t.startFree}
            </Link>
            <Link href={at("/download")} className="btn-secondary btn-lg">
              {t.downloadApp}
            </Link>
          </div>
          <p className="mt-4 text-xs text-subtle-foreground">
            {launchPromoUntil ? fmt(t.freeUntilNoCard, { date: lastFreeDay(launchPromoUntil, lang) }) : t.noCard}
          </p>
          <div className="mx-auto mt-14 max-w-5xl">
            <Picture
              src="/images/hero.jpg"
              alt={t.heroAlt}
              width={1312}
              height={816}
              priority
            />
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="border-y border-border bg-card py-20">
        <div className="site-container">
          <SectionTitle eyebrow={t.howEyebrow} title={t.howTitle} />
          <div className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((s) => (
              <div
                key={s.n}
                className="overflow-hidden rounded-xl border border-border bg-background"
              >
                <ThemedImage
                  src={s.image}
                  alt=""
                  width={1200}
                  height={896}
                  sizes="(min-width: 768px) 33vw, 100vw"
                  className="h-auto w-full border-b border-border"
                />
                <div className="p-6">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-foreground">
                    {s.n}
                  </span>
                  <h3 className="mt-5 text-lg font-semibold text-foreground">
                    {s.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted-foreground">
                    {s.text}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Features */}
      <section className="site-container py-20">
        <SectionTitle
          eyebrow={t.featuresEyebrow}
          title={t.featuresTitle}
          text={t.featuresText}
        />
        <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((f) => (
            <Link
              key={f.slug}
              href={at(`/features/${f.slug}`)}
              className="group rounded-xl border border-border bg-card p-6 transition-colors hover:border-primary/40"
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <SiteIcon name={f.icon} />
              </span>
              <h3 className="mt-5 text-base font-semibold text-foreground">
                {all.features[f.slug]?.title ?? f.title}
              </h3>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">
                {all.features[f.slug]?.summary ?? f.summary}
              </p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-primary">
                {t.learnMore}{" "}
                <ArrowRight
                  size={14}
                  className="transition-transform group-hover:translate-x-0.5"
                />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Team */}
      <section className="border-y border-border bg-card py-20">
        <div className="site-container grid items-center gap-12 lg:grid-cols-2">
          <div>
            <p className="text-sm font-semibold text-primary">{t.teamEyebrow}</p>
            <h2 className="mt-2 text-3xl font-semibold text-foreground sm:text-4xl">
              {t.teamTitle}
            </h2>
            <p className="mt-4 text-muted-foreground">{t.teamText}</p>
            <ul className="mt-6 space-y-3 text-sm text-foreground">
              {t.teamPoints.map((p) => (
                <li key={p} className="flex items-center gap-2.5">
                  <Check size={16} className="text-primary" /> {p}
                </li>
              ))}
            </ul>
            <Link href={at("/features/team")} className="btn-secondary mt-8">
              {t.teamButton}
            </Link>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-background">
            {t.roles.map((r, i) => (
              <div
                key={r.role}
                className={
                  i ? "flex gap-4 border-t border-border p-5" : "flex gap-4 p-5"
                }
              >
                <span className="w-20 shrink-0 text-sm font-semibold text-foreground">
                  {r.role}
                </span>
                <span className="text-sm text-muted-foreground">{r.text}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Automation */}
      <section className="site-container grid items-center gap-12 py-20 lg:grid-cols-2">
        <div className="order-2 lg:order-1">
          <div className="overflow-hidden rounded-xl border border-border bg-[var(--code-bg)]">
            <div className="flex items-center gap-1.5 border-b border-border bg-[var(--code-head)] px-4 py-2.5">
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
              <span className="ml-2 font-mono text-xs text-muted-foreground">start-profile.js</span>
            </div>
            <div
              className="overflow-x-auto p-5 font-mono text-[12.5px] leading-6"
              dangerouslySetInnerHTML={{ __html: highlight(snippet, "js") }}
            />
          </div>
        </div>
        <div className="order-1 lg:order-2">
          <p className="text-sm font-semibold text-primary">{t.autoEyebrow}</p>
          <h2 className="mt-2 text-3xl font-semibold text-foreground sm:text-4xl">
            {t.autoTitle}
          </h2>
          <p className="mt-4 text-muted-foreground">{t.autoText}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={at("/docs/local-api")} className="btn-secondary">
              {t.autoButton}
            </Link>
          </div>
        </div>
      </section>

      {/* Use cases */}
      <section className="border-y border-border bg-card py-20">
        <div className="site-container">
          <SectionTitle
            eyebrow={t.useCasesEyebrow}
            title={t.useCasesTitle}
          />
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {USE_CASES.map((u) => (
              <Link
                key={u.slug}
                href={at(`/use-cases/${u.slug}`)}
                className="rounded-xl border border-border bg-background p-5 transition-colors hover:border-primary/40"
              >
                <SiteIcon name={u.icon} className="text-primary" />
                <h3 className="mt-4 text-sm font-semibold text-foreground">
                  {all.useCases[u.slug]?.title ?? u.title}
                </h3>
                <p className="mt-1.5 text-xs leading-5 text-muted-foreground">
                  {all.useCases[u.slug]?.summary ?? u.summary}
                </p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Pricing */}
      <section className="site-container py-20">
        {/* during the launch offer: the free offer, then the plans with their prices after it */}
        {launchPromoUntil && (
          <div className="mb-20">
            <LaunchOffer until={launchPromoUntil} lang={lang} />
          </div>
        )}
        <SectionTitle
          eyebrow={t.pricingEyebrow}
          title={launchPromoUntil ? fmt(t.plansFrom, { date: firstPaidDay(launchPromoUntil, lang) }) : t.pricingTitle}
        />
        <div className="mt-12">
          <PricingTable plans={plans} paidFrom={launchPromoUntil ? firstPaidDay(launchPromoUntil, lang) : undefined} t={all.pricingTable} lang={lang} />
        </div>
        <div className="mt-8 text-center">
          <Link href={at("/pricing")} className="btn-secondary">
            {t.comparePlans}
          </Link>
        </div>
      </section>

      {/* FAQ */}
      <section className="border-t border-border bg-card py-20">
        <div className="site-container max-w-3xl">
          <SectionTitle title={t.questions} />
          <div className="mt-10">
            <Faq items={all.faq} />
          </div>
        </div>
      </section>

      <CtaBand lang={lang} />
    </>
  );
}
