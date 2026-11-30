import type { Metadata } from "next";
import Link from "next/link";
import { PageHero } from "@/components/site/Section";
import { formatDate, listEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Blog", description: "Guides and news from the DiceLogin team." };

export default function BlogIndex() {
  const posts = listEntries("blog");
  return (
    <>
      <PageHero eyebrow="Blog" title="Guides and news" text="Practical tips for working with many accounts, and what's new in DiceLogin." />
      <section className="site-container grid gap-5 py-16 md:grid-cols-2">
        {posts.map((p) => (
          <Link key={p.slug} href={`/blog/${p.slug}`} className="rounded-xl border border-border bg-card p-6 hover:border-primary/40">
            <time className="text-xs text-subtle-foreground">{formatDate(p.date)}</time>
            <h2 className="mt-2 text-lg font-semibold text-foreground">{p.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>
          </Link>
        ))}
      </section>
    </>
  );
}
