import type { MetadataRoute } from "next";
import { COMPETITORS, SYSTEMS_SEO } from "@/content/compare";
import { FEATURES, USE_CASES } from "@/content/site";
import { listEntries } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [docs, blog, legal, changelog] = await Promise.all([
    listEntries("docs"),
    listEntries("blog"),
    listEntries("legal"),
    listEntries("changelog"),
  ]);
  const url = (p: string) => `${SITE_URL}${p}`;
  // a list changes when its newest entry does
  const newest = (list: { date?: string }[]) => list.map((e) => e.date ?? "").sort().at(-1) || undefined;
  const changed: Record<string, string | undefined> = { "/blog": newest(blog), "/changelog": newest(changelog) };
  const pages = ["/", "/features", "/use-cases", "/pricing", "/download", "/docs", "/blog", "/changelog", "/about", "/contact", "/report-abuse", "/check", "/compare", "/antidetect-browser", "/signup"];
  return [
    ...pages.map((p) => ({ url: url(p), ...(changed[p] ? { lastModified: changed[p] } : {}) })),
    ...FEATURES.map((f) => ({ url: url(`/features/${f.slug}`) })),
    ...USE_CASES.map((u) => ({ url: url(`/use-cases/${u.slug}`) })),
    ...COMPETITORS.map((c) => ({ url: url(`/compare/${c.slug}`) })),
    ...SYSTEMS_SEO.map((o) => ({ url: url(`/antidetect-browser/${o.slug}`) })),
    ...docs.map((d) => ({ url: url(`/docs/${d.slug}`) })),
    ...blog.map((b) => ({ url: url(`/blog/${b.slug}`), lastModified: b.date })),
    ...legal.map((l) => ({ url: url(`/${l.slug}`), lastModified: l.date })),
  ];
}
