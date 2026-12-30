import Link from "next/link";
import Logo from "@/components/brand/Logo";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { FEATURES, USE_CASES } from "@/content/site";
import { getSiteSettings, socialLinks } from "@/lib/siteSettings";
import { localHref, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/format";
import { messages } from "@/i18n/messages";

const columnsFor = (lang: Locale) => {
  const t = messages(lang);
  const f = t.footer;
  const link = (href: string, label: string) => ({ href: localHref(lang, href), label });
  return [
    {
      title: f.product,
      links: [
        link("/features", f.features),
        link("/pricing", f.pricing),
        link("/download", f.download),
        link("/changelog", f.changelog),
        ...FEATURES.slice(0, 3).map((x) => link(`/features/${x.slug}`, t.features[x.slug]?.title ?? x.title)),
      ],
    },
    {
      title: f.useCases,
      links: USE_CASES.map((u) => link(`/use-cases/${u.slug}`, t.useCases[u.slug]?.title ?? u.title)),
    },
    {
      title: f.resources,
      links: [
        link("/docs", f.docs),
        link("/docs/local-api", f.localApi),
        link("/check", f.check),
        link("/antidetect-browser", f.whatIs),
        link("/compare", f.compare),
        link("/antidetect-browser/mac", f.forMac),
        link("/antidetect-browser/linux", f.forLinux),
        link("/fingerprint-report", f.fingerprintReport),
        link("/blog", f.blog),
        link("/contact", f.contact),
      ],
    },
    {
      title: f.company,
      links: [
        link("/about", f.about),
        link("/terms", f.terms),
        link("/privacy", f.privacy),
        link("/acceptable-use", f.acceptableUse),
        link("/refund-policy", f.refunds),
        link("/cookies", f.cookies),
        link("/open-source", f.openSource),
      ],
    },
  ];
};

export default async function SiteFooter({ lang = "en" }: { lang?: Locale }) {
  const t = messages(lang).footer;
  const columns = columnsFor(lang);
  const { contactEmail, social } = await getSiteSettings();
  const links = socialLinks(social);
  return (
    <footer className="border-t border-border bg-card">
      <div className="site-container grid gap-10 py-14 sm:grid-cols-2 md:grid-cols-4 lg:grid-cols-[1.2fr_repeat(4,1fr)]">
        <div className="space-y-4 sm:col-span-2 md:col-span-4 lg:col-span-1">
          <Logo height={28} />
          <p className="max-w-xs text-sm text-muted-foreground">
            {t.tagline}
          </p>
          <a href={`mailto:${contactEmail}`} className="block text-sm text-muted-foreground hover:text-foreground tap">
            {contactEmail}
          </a>
          {links.length > 0 && (
            <ul className="flex flex-wrap gap-x-4 gap-y-2">
              {links.map((l) => (
                <li key={l.network}>
                  <a href={l.href} target="_blank" rel="noopener noreferrer" className="text-sm text-muted-foreground hover:text-foreground tap">
                    {l.label}
                  </a>
                </li>
              ))}
            </ul>
          )}
        </div>
        {columns.map((col) => (
          <div key={col.title}>
            <p className="text-sm font-semibold text-foreground">{col.title}</p>
            <ul className="mt-4 space-y-2.5">
              {col.links.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="text-sm text-muted-foreground transition-colors hover:text-foreground tap">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="border-t border-border">
        <div className="site-container flex flex-col items-center justify-between gap-3 py-6 text-xs text-subtle-foreground sm:flex-row">
          <span>{fmt(t.rights, { year: new Date().getFullYear() })}</span>
          <ThemeToggle showLabels={false} />
        </div>
      </div>
    </footer>
  );
}
