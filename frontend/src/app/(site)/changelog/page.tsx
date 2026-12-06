import type { Metadata } from "next";
import { Prose } from "@/components/site/Prose";
import Picture from "@/components/site/Picture";
import { PageHero } from "@/components/site/Section";
import { formatDate, listEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Changelog", description: "What's new in each version of DiceLogin." };

export const revalidate = 60;

export default async function ChangelogPage() {
  const releases = await listEntries("changelog");
  return (
    <>
      <PageHero eyebrow="Changelog" title="What's new" text="Every DiceLogin release, newest first." />
      <section className="site-container pt-12">
        <Picture src="/images/changelog.jpg" alt="" width={1568} height={672} priority className="mx-auto max-w-4xl" />
      </section>
      <section className="site-container max-w-4xl py-16">
        <ol className="space-y-14">
          {releases.map((r) => (
            <li key={r.slug} className="grid gap-4 md:grid-cols-[180px_1fr]">
              <div>
                <p className="font-semibold text-foreground">{r.title}</p>
                <time className="text-sm text-subtle-foreground">{formatDate(r.date)}</time>
              </div>
              <div className="rounded-xl border border-border bg-card p-6">
                {r.description && <p className="mb-4 font-medium text-foreground">{r.description}</p>}
                <Prose html={r.html} />
              </div>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
