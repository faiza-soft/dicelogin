import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import SiteIcon from "@/components/site/SiteIcon";
import { CtaBand, PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import AppShot from "@/components/site/AppShot";
import { FEATURE_IMAGES, FEATURE_SHOTS } from "@/content/images";
import { FEATURES } from "@/content/site";
import { breadcrumbLd } from "@/lib/seo";
import { localHref, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/format";
import { messages } from "@/i18n/messages";
import { FEATURES_PAGE } from "@/i18n/pages/features";

/** A feature's title, summary, intro and points in this language */
const featureIn = (lang: Locale, slug: string) => {
  const f = FEATURES.find((x) => x.slug === slug);
  if (!f) return undefined;
  const item = FEATURES_PAGE[lang].items[slug] ?? FEATURES_PAGE.en.items[slug];
  return { ...f, ...(messages(lang).features[slug] ?? {}), ...item };
};

/** All features (/features) */
export function FeaturesPage({ lang }: { lang: Locale }) {
  const t = FEATURES_PAGE[lang];
  return (
    <>
      <PageHero eyebrow={t.eyebrow} title={t.heroTitle} text={t.heroText} />
      <div className="site-container space-y-6 py-16">
        {FEATURES.map(({ slug }) => featureIn(lang, slug)!).map((f) => (
          <section key={f.slug} id={f.slug} className="grid gap-8 rounded-2xl border border-border bg-card p-7 md:grid-cols-[1fr_1.4fr] md:p-10">
            <div>
              <span className="flex size-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <SiteIcon name={f.icon} size={22} />
              </span>
              <h2 className="mt-5 text-2xl font-semibold text-foreground">{f.title}</h2>
              <p className="mt-3 text-muted-foreground">{f.intro}</p>
              <Link href={localHref(lang, `/features/${f.slug}`)} className="btn-secondary mt-6">
                {t.details}
              </Link>
            </div>
            <ul className="grid content-start gap-4 sm:grid-cols-2">
              {f.points.map((p) => (
                <li key={p.title} className="flex gap-3">
                  <Check size={16} className="mt-0.5 shrink-0 text-primary" />
                  <span>
                    <span className="block text-sm font-medium text-foreground">{p.title}</span>
                    <span className="mt-0.5 block text-sm text-muted-foreground">{p.text}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <CtaBand lang={lang} />
    </>
  );
}

/** The title and summary of a feature page, for its metadata */
export const featureMeta = (lang: Locale, slug: string) => {
  const f = featureIn(lang, slug);
  return f ? { title: f.title, summary: f.summary } : undefined;
};

/** One feature (/features/[slug]) */
export function FeaturePage({ lang, slug }: { lang: Locale; slug: string }) {
  const t = FEATURES_PAGE[lang];
  const feature = featureIn(lang, slug);
  if (!feature) notFound();
  const others = FEATURES.filter((f) => f.slug !== slug)
    .slice(0, 3)
    .map((f) => featureIn(lang, f.slug)!);

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: t.eyebrow, path: localHref(lang, "/features") },
          { name: feature.title, path: localHref(lang, `/features/${slug}`) },
        ])}
      />
      <PageHero eyebrow={t.eyebrow} title={feature.title} text={feature.intro}>
        <Link href="/signup" className="btn-primary btn-lg">
          {t.tryFree}
        </Link>
      </PageHero>
      {FEATURE_IMAGES[feature.slug] && (
        <section className="site-container pt-16">
          <Picture src={FEATURE_IMAGES[feature.slug]} alt={feature.title} priority className="mx-auto max-w-5xl" />
        </section>
      )}
      <section className="site-container py-16">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {feature.points.map((p) => (
            <div key={p.title} className="rounded-xl border border-border bg-card p-6">
              <span className="flex size-9 items-center justify-center rounded-lg bg-primary-soft text-primary">
                <SiteIcon name={feature.icon} size={18} />
              </span>
              <h2 className="mt-4 text-base font-semibold text-foreground">{p.title}</h2>
              <p className="mt-2 text-sm leading-6 text-muted-foreground">{p.text}</p>
            </div>
          ))}
        </div>
      </section>
      {FEATURE_SHOTS[feature.slug] && (
        <section className="site-container pb-16">
          <h2 className="text-center text-2xl font-semibold text-foreground">{t.inTheApp}</h2>
          <AppShot name={FEATURE_SHOTS[feature.slug]} alt={fmt(t.shotAlt, { title: feature.title })} className="mx-auto mt-8 max-w-5xl" />
        </section>
      )}
      <section className="border-t border-border bg-card py-16">
        <div className="site-container">
          <h2 className="text-xl font-semibold text-foreground">{t.more}</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {others.map((f) => (
              <Link key={f.slug} href={localHref(lang, `/features/${f.slug}`)} className="group rounded-xl border border-border bg-background p-5 hover:border-primary/40">
                <SiteIcon name={f.icon} className="text-primary" />
                <h3 className="mt-3 text-sm font-semibold text-foreground">{f.title}</h3>
                <p className="mt-1.5 text-sm text-muted-foreground">{f.summary}</p>
                <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                  {t.learnMore} <ArrowRight size={14} />
                </span>
              </Link>
            ))}
          </div>
        </div>
      </section>
      <CtaBand lang={lang} />
    </>
  );
}
