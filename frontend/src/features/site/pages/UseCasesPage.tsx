import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import SiteIcon from "@/components/site/SiteIcon";
import { CtaBand, PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import { USE_CASE_IMAGES } from "@/content/images";
import { FEATURES, USE_CASES } from "@/content/site";
import { breadcrumbLd } from "@/lib/seo";
import { localHref, type Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import { USE_CASES_PAGE } from "@/i18n/pages/useCases";

/** A use case's title, summary, page title, intro and list in this language */
const caseIn = (lang: Locale, slug: string) => {
  const u = USE_CASES.find((x) => x.slug === slug);
  if (!u) return undefined;
  const item = USE_CASES_PAGE[lang].items[slug] ?? USE_CASES_PAGE.en.items[slug];
  return { ...u, ...(messages(lang).useCases[slug] ?? {}), ...item };
};

/** All use cases (/use-cases) */
export function UseCasesPage({ lang }: { lang: Locale }) {
  const t = USE_CASES_PAGE[lang];
  return (
    <>
      <PageHero eyebrow={t.eyebrow} title={t.heroTitle} text={t.heroText} />
      <div className="site-container grid gap-5 py-16 md:grid-cols-2">
        {USE_CASES.map(({ slug }) => caseIn(lang, slug)!).map((u) => (
          <Link key={u.slug} href={localHref(lang, `/use-cases/${u.slug}`)} className="group rounded-2xl border border-border bg-card p-7 hover:border-primary/40">
            <span className="flex size-11 items-center justify-center rounded-lg bg-primary-soft text-primary">
              <SiteIcon name={u.icon} size={22} />
            </span>
            <h2 className="mt-5 text-xl font-semibold text-foreground">{u.title}</h2>
            <p className="mt-2 text-muted-foreground">{u.summary}</p>
            <span className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary">
              {t.readMore} <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
      <CtaBand lang={lang} />
    </>
  );
}

/** The title and summary of a use-case page, for its metadata */
export const caseMeta = (lang: Locale, slug: string) => {
  const u = caseIn(lang, slug);
  return u ? { title: u.metaTitle, summary: u.summary } : undefined;
};

/** One use case (/use-cases/[slug]) */
export function UseCasePage({ lang, slug }: { lang: Locale; slug: string }) {
  const t = USE_CASES_PAGE[lang];
  const useCase = caseIn(lang, slug);
  if (!useCase) notFound();
  const features = messages(lang).features;

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: t.eyebrow, path: localHref(lang, "/use-cases") },
          { name: useCase.title, path: localHref(lang, `/use-cases/${slug}`) },
        ])}
      />
      <PageHero eyebrow={t.eyebrow} title={useCase.title} text={useCase.intro}>
        <Link href="/signup" className="btn-primary btn-lg">
          {t.startFree}
        </Link>
      </PageHero>
      {USE_CASE_IMAGES[useCase.slug] && (
        <section className="site-container pt-16">
          <Picture src={USE_CASE_IMAGES[useCase.slug]} alt={useCase.title} priority className="mx-auto max-w-5xl" />
        </section>
      )}
      <section className="site-container grid gap-12 py-16 lg:grid-cols-[1fr_1.2fr]">
        <div>
          <h2 className="text-2xl font-semibold text-foreground">{t.howTitle}</h2>
          <ul className="mt-6 space-y-4">
            {useCase.how.map((h) => (
              <li key={h} className="flex gap-3 text-foreground">
                <Check size={18} className="mt-0.5 shrink-0 text-primary" />
                {h}
              </li>
            ))}
          </ul>
          <p className="mt-8 rounded-lg border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
            {t.rulesBefore}
            <Link href="/acceptable-use" className="font-medium text-primary hover:underline">
              {t.rulesLink}
            </Link>
            {t.rulesAfter}
          </p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          {FEATURES.slice(0, 4).map((f) => (
            <Link key={f.slug} href={localHref(lang, `/features/${f.slug}`)} className="rounded-xl border border-border bg-card p-5 hover:border-primary/40">
              <h3 className="text-sm font-semibold text-foreground">{features[f.slug]?.title ?? f.title}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground">{features[f.slug]?.summary ?? f.summary}</p>
            </Link>
          ))}
        </div>
      </section>
      <CtaBand lang={lang} />
    </>
  );
}
