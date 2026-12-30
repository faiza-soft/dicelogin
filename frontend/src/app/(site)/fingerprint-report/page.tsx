import type { Metadata } from "next";
import { Prose } from "@/components/site/Prose";
import { PageHero } from "@/components/site/Section";
import { formatDate, listReports } from "@/lib/content";

// content/reports/<year>-<month>.md, made with scripts/fingerprint-report.mjs

export const metadata: Metadata = {
  title: "Fingerprint report",
  description: "What sites see in DiceLogin's browsers: the results of our fingerprint tests, month by month, including what they still notice.",
};

export default function FingerprintReportPage() {
  return (
    <>
      <PageHero eyebrow="Fingerprint report" title="What sites see" text="The results of our fingerprint tests, month by month, including what sites still notice." />
      <section className="site-container max-w-4xl space-y-14 py-16">
        {listReports().map((r) => (
          <article key={r.slug} id={r.slug} className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-2xl font-semibold text-foreground">{r.title}</h2>
            <time dateTime={r.date} className="text-sm text-subtle-foreground">
              {formatDate(r.date)}
            </time>
            {r.description && <p className="mt-4 font-medium text-foreground">{r.description}</p>}
            <Prose html={r.html} />
          </article>
        ))}
      </section>
    </>
  );
}
