import Link from "next/link";
import { Download, Monitor, RefreshCw, ShieldCheck } from "lucide-react";
import { PageHero } from "@/components/site/Section";
import Picture from "@/components/site/Picture";
import { getLatestRelease } from "@/lib/release";
import DownloadChooser from "@/features/site/DownloadChooser";
import OsIcon from "@/features/site/OsIcon";
import { localHref, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/format";
import { DOWNLOAD_PAGE, chooserWords, systemsIn } from "@/i18n/pages/download";

/** The download page in any of the website's languages */
export default async function DownloadPage({ lang }: { lang: Locale }) {
  const latest = await getLatestRelease();
  const t = DOWNLOAD_PAGE[lang];
  const SYSTEMS = systemsIn(lang);
  const requirements = [...SYSTEMS.map((s) => [s.name, s.requirement]), ...t.requirements];
  return (
    <>
      <PageHero eyebrow={t.eyebrow} title={t.heroTitle} text={t.heroText}>
        <DownloadChooser downloads={latest.downloads} version={latest.version} t={chooserWords(lang)} systems={SYSTEMS} />
      </PageHero>

      <section className="site-container pt-16">
        <Picture src="/images/download.jpg" alt={t.imageAlt} width={1568} height={672} priority className="mx-auto max-w-5xl" />
      </section>

      <section className="site-container grid gap-5 py-16 md:grid-cols-3">
        {[Monitor, ShieldCheck, RefreshCw].map((icon, i) => ({ icon, ...t.steps[i] })).map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-xl border border-border bg-card p-6">
            <Icon size={20} className="text-primary" />
            <h2 className="mt-4 font-semibold text-foreground">{title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{text}</p>
          </div>
        ))}
      </section>

      <section className="site-container pb-16">
        <h2 className="text-xl font-semibold text-foreground">{t.allDownloads}</h2>
        <div className="mt-5 grid gap-5 lg:grid-cols-3">
          {SYSTEMS.map((sys) => (
            <div key={sys.os} id={sys.os} className="flex scroll-mt-24 flex-col rounded-xl border border-border bg-card p-6">
              <h3 className="flex items-center gap-2 font-semibold text-foreground">
                <OsIcon os={sys.os} size={18} /> {sys.name}
              </h3>
              <ul className="mt-4 space-y-2">
                {sys.files.map((f) => (
                  <li key={f.key} className="flex items-center justify-between gap-3 rounded-lg border border-border px-3 py-2.5">
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground">{f.label}</p>
                      <p className="text-xs text-muted-foreground">{f.hint}</p>
                    </div>
                    {latest.downloads[f.key] ? (
                      <a href={latest.downloads[f.key]} className="btn-secondary shrink-0" aria-label={fmt(t.downloadAria, { system: sys.name, file: f.label })}>
                        <Download size={14} /> {t.download}
                      </a>
                    ) : (
                      <span className="shrink-0 text-xs text-muted-foreground">{t.comingSoon}</span>
                    )}
                  </li>
                ))}
              </ul>
              <p className="mt-4 text-sm text-muted-foreground">{sys.install}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="site-container pb-20">
        <h2 className="text-xl font-semibold text-foreground">{t.requirementsTitle}</h2>
        <dl className="mt-5 divide-y divide-border rounded-xl border border-border bg-card">
          {requirements.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-1 px-5 py-3.5 sm:flex-row sm:gap-6">
              <dt className="w-32 shrink-0 text-sm font-medium text-foreground">{k}</dt>
              <dd className="text-sm text-muted-foreground">{v}</dd>
            </div>
          ))}
        </dl>
        <p className="mt-6 text-sm text-muted-foreground">
          {t.changelogBefore}
          <Link href={localHref(lang, "/changelog")} className="font-medium text-primary hover:underline">
            {t.changelogLink}
          </Link>
          {t.changelogAfter}
        </p>
      </section>
    </>
  );
}
