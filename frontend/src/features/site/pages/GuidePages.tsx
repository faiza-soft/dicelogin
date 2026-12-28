import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowRight, Check } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import Faq from "@/components/site/Faq";
import OsIcon from "@/features/site/OsIcon";
import { CtaBand, PageHero, SectionTitle } from "@/components/site/Section";
import { COMPETITORS, SYSTEMS_SEO } from "@/content/compare";
import type { Os } from "@/lib/platforms";
import { breadcrumbLd } from "@/lib/seo";
import { localHref, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/format";
import { GUIDE_PAGE } from "@/i18n/pages/guide";

/** A system page's words in this language */
const systemIn = (lang: Locale, slug: string) => {
  const s = SYSTEMS_SEO.find((x) => x.slug === slug);
  return s && { ...s, ...(GUIDE_PAGE[lang].systems[slug] ?? GUIDE_PAGE.en.systems[slug]) };
};

/** The title and intro of a system page, for its metadata */
export const systemMeta = (lang: Locale, slug: string) => systemIn(lang, slug);

/** What an antidetect browser is (/antidetect-browser) */
export function GuidePage({ lang }: { lang: Locale }) {
  const t = GUIDE_PAGE[lang];
  const at = (href: string) => localHref(lang, href);
  return (
    <>
      <JsonLd data={breadcrumbLd([{ name: t.breadcrumb, path: at("/antidetect-browser") }])} />
      <PageHero eyebrow={t.eyebrow} title={t.heroTitle} text={t.heroText}>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={at("/download")} className="btn-primary btn-lg">
            {t.download}
          </Link>
          <Link href="/check" className="btn-secondary btn-lg">
            {t.testBrowser}
          </Link>
        </div>
      </PageHero>

      <section className="site-container py-16">
        <SectionTitle title={t.signalsTitle} text={t.signalsText} />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {t.signals.map((s) => (
            <div key={s.title} className="rounded-xl border border-border bg-card p-6">
              <h3 className="font-semibold text-foreground">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
        <p className="mx-auto mt-8 max-w-2xl text-center text-sm text-muted-foreground">
          {t.agreeBefore}
          <Link href="/check" className="font-medium text-primary hover:underline">
            {t.agreeLink}
          </Link>
          {t.agreeAfter}
        </p>
      </section>

      <section className="border-y border-border bg-card py-16">
        <div className="site-container grid gap-12 lg:grid-cols-2">
          <div>
            <h2 className="text-2xl font-semibold text-foreground">{t.usesTitle}</h2>
            <ul className="mt-6 space-y-3">
              {t.uses.map((u) => (
                <li key={u} className="flex gap-3 text-foreground">
                  <Check size={18} className="mt-0.5 shrink-0 text-primary" />
                  {u}
                </li>
              ))}
            </ul>
            <p className="mt-6 text-sm text-muted-foreground">
              {t.moreBefore}
              <Link href={at("/use-cases")} className="font-medium text-primary hover:underline">
                {t.moreLink}
              </Link>
              {t.moreAfter}
            </p>
          </div>
          <div>
            <h2 className="text-2xl font-semibold text-foreground">{t.lookTitle}</h2>
            <ul className="mt-6 space-y-3 text-foreground">
              {t.look.map((l) => (
                <li key={l.strong}>
                  <strong>{l.strong}</strong>
                  {l.text}
                </li>
              ))}
              <li>
                <strong>{t.price.strong}</strong>
                {t.price.before}
                <Link href={at("/compare")} className="font-medium text-primary hover:underline">
                  {t.price.link}
                </Link>
                {t.price.after}
              </li>
            </ul>
          </div>
        </div>
      </section>

      <section className="site-container py-16">
        <SectionTitle title={t.systemsTitle} />
        <div className="mt-10 grid gap-5 md:grid-cols-3">
          {SYSTEMS_SEO.map(({ slug }) => systemIn(lang, slug)!).map((s) => (
            <Link key={s.slug} href={at(`/antidetect-browser/${s.slug}`)} className="group rounded-xl border border-border bg-card p-6 hover:border-primary/40">
              <OsIcon os={s.slug as Os} size={22} className="text-foreground" />
              <h3 className="mt-4 font-semibold text-foreground">{s.title}</h3>
              <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
                {t.readMore} <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
        <p className="mt-8 text-center text-sm text-muted-foreground">
          {t.comparing}{" "}
          {COMPETITORS.map((c, i) => (
            <span key={c.slug}>
              {i > 0 && " · "}
              <Link href={at(`/compare/${c.slug}`)} className="font-medium text-primary hover:underline">
                DiceLogin vs {c.name}
              </Link>
            </span>
          ))}
        </p>
      </section>

      <section className="site-container max-w-3xl pb-8">
        <h2 className="text-2xl font-semibold text-foreground">{t.questions}</h2>
        <div className="mt-6">
          <Faq items={t.faq} />
        </div>
      </section>
      <CtaBand lang={lang} />
    </>
  );
}

/** DiceLogin on one system (/antidetect-browser/[os]) */
export function SystemPage({ lang, slug }: { lang: Locale; slug: string }) {
  const t = GUIDE_PAGE[lang];
  const at = (href: string) => localHref(lang, href);
  const s = systemIn(lang, slug);
  if (!s) notFound();
  const others = SYSTEMS_SEO.filter((o) => o.slug !== s.slug).map((o) => systemIn(lang, o.slug)!);

  return (
    <>
      <JsonLd
        data={breadcrumbLd([
          { name: t.breadcrumb, path: at("/antidetect-browser") },
          { name: s.name, path: at(`/antidetect-browser/${s.slug}`) },
        ])}
      />
      <PageHero eyebrow={fmt(t.systemEyebrow, { name: s.name })} title={s.title} text={s.intro}>
        <div className="flex flex-wrap justify-center gap-3">
          <Link href={at(`/download#${s.downloadAnchor}`)} className="btn-primary btn-lg">
            <OsIcon os={s.slug as Os} size={18} />
            {fmt(t.downloadFor, { name: s.name })}
          </Link>
          <Link href={at("/features")} className="btn-secondary btn-lg">
            {t.allFeatures}
          </Link>
        </div>
      </PageHero>

      <section className="site-container py-16">
        <div className="grid gap-5 md:grid-cols-3">
          {s.points.map((p) => (
            <div key={p.title} className="rounded-xl border border-border bg-card p-6">
              <h2 className="font-semibold text-foreground">{p.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="site-container max-w-3xl pb-8">
        <h2 className="text-2xl font-semibold text-foreground">{t.questions}</h2>
        <div className="mt-6">
          <Faq items={s.faq} />
        </div>
        <div className="mt-10 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <p className="font-medium text-foreground">{t.otherSystems}</p>
            <ul className="mt-2 space-y-1">
              {others.map((o) => (
                <li key={o.slug}>
                  <Link href={at(`/antidetect-browser/${o.slug}`)} className="inline-flex items-center gap-1 text-primary hover:underline">
                    {o.title} <ArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-medium text-foreground">{t.compare}</p>
            <ul className="mt-2 space-y-1">
              {COMPETITORS.map((c) => (
                <li key={c.slug}>
                  <Link href={at(`/compare/${c.slug}`)} className="inline-flex items-center gap-1 text-primary hover:underline">
                    DiceLogin vs {c.name} <ArrowRight size={14} />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>
      <CtaBand lang={lang} />
    </>
  );
}
