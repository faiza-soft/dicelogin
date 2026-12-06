import type { Metadata } from "next";
import ThemedImage from "@/components/site/ThemedImage";
import Link from "next/link";
import { PageHero } from "@/components/site/Section";
import { formatDate, listEntries } from "@/lib/content";

export const metadata: Metadata = { title: "Blog", description: "Guides and news from the DiceLogin team." };

export const revalidate = 60;

export default async function BlogIndex() {
  const posts = await listEntries("blog");
  return (
    <>
      <PageHero eyebrow="Blog" title="Guides and news" text="Practical tips for working with many accounts, and what's new in DiceLogin." />
      <section className="site-container grid gap-5 py-16 md:grid-cols-2">
        {posts.map((p) => (
          <Link key={p.slug} href={`/blog/${p.slug}`} className="overflow-hidden rounded-xl border border-border bg-card hover:border-primary/40">
            {p.cover && <ThemedImage src={p.cover} alt="" width={1424} height={752} sizes="(min-width: 768px) 50vw, 100vw" className="h-auto w-full" />}
            <div className="p-6">
            <time className="text-xs text-subtle-foreground">{formatDate(p.date)}</time>
            <h2 className="mt-2 text-lg font-semibold text-foreground">{p.title}</h2>
            <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>
            </div>
          </Link>
        ))}
      </section>
    </>
  );
}
