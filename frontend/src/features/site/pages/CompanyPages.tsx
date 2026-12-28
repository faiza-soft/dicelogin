import Link from "next/link";
import { Suspense } from "react";
import { BookOpen, LifeBuoy, Mail } from "lucide-react";
import { CtaBand, PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import CustomPlanForm from "@/features/site/CustomPlanForm";
import { getSiteSettings } from "@/lib/siteSettings";
import { localHref, type Locale } from "@/i18n/config";
import { COMPANY_PAGES } from "@/i18n/pages/company";

/** /about in any of the website's languages */
export function AboutPage({ lang }: { lang: Locale }) {
  const t = COMPANY_PAGES[lang].about;
  return (
    <>
      <PageHero eyebrow={t.eyebrow} title={t.heroTitle} text={t.heroText} />
      <section className="site-container pt-16">
        <Picture src="/images/about.jpg" alt={t.imageAlt} width={1568} height={672} priority className="mx-auto max-w-5xl" />
      </section>
      <section className="site-container grid gap-5 py-16 md:grid-cols-3">
        {t.values.map((v) => (
          <div key={v.title} className="rounded-xl border border-border bg-card p-6">
            <h2 className="font-semibold text-foreground">{v.title}</h2>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">{v.text}</p>
          </div>
        ))}
      </section>
      <CtaBand lang={lang} />
    </>
  );
}

/** /contact in any of the website's languages */
export async function ContactPage({ lang }: { lang: Locale }) {
  const { contactEmail } = await getSiteSettings();
  const { contact: t, form } = COMPANY_PAGES[lang];
  return (
    <>
      <PageHero eyebrow={t.eyebrow} title={t.heroTitle} text={t.heroText} />
      <section className="site-container pt-16">
        <Picture src="/images/support.jpg" alt="" width={1568} height={672} priority className="mx-auto max-w-5xl" />
      </section>
      <section className="site-container grid gap-5 py-16 md:grid-cols-3">
        <a href={`mailto:${contactEmail}`} className="rounded-xl border border-border bg-card p-6 hover:border-primary/40">
          <Mail size={20} className="text-primary" />
          <h2 className="mt-4 font-semibold text-foreground">{t.emailTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{contactEmail}</p>
          <p className="mt-1 text-xs text-subtle-foreground">{t.emailNote}</p>
        </a>
        <Link href="/account/support" className="rounded-xl border border-border bg-card p-6 hover:border-primary/40">
          <LifeBuoy size={20} className="text-primary" />
          <h2 className="mt-4 font-semibold text-foreground">{t.ticketTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t.ticketText}</p>
        </Link>
        <Link href="/docs" className="rounded-xl border border-border bg-card p-6 hover:border-primary/40">
          <BookOpen size={20} className="text-primary" />
          <h2 className="mt-4 font-semibold text-foreground">{t.docsTitle}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t.docsText}</p>
        </Link>
      </section>
      <section id="custom" className="site-container max-w-3xl scroll-mt-24 pb-16">
        <h2 className="text-2xl font-semibold text-foreground">{t.customTitle}</h2>
        <p className="mt-2 text-sm text-muted-foreground">{t.customText}</p>
        <div className="mt-6">
          <Suspense>
            <CustomPlanForm t={form} />
          </Suspense>
        </div>
      </section>
      <section className="site-container pb-20">
        <p className="rounded-lg border border-border bg-muted/50 p-4 text-sm text-muted-foreground">
          {t.abuseBefore}
          <Link href={localHref(lang, "/report-abuse")} className="font-medium text-primary hover:underline">
            {t.abuseLink}
          </Link>
          {t.abuseAfter}
        </p>
      </section>
    </>
  );
}
