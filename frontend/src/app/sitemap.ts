import type { MetadataRoute } from "next";
import { COMPETITORS, SYSTEMS_SEO } from "@/content/compare";
import { FEATURES, USE_CASES } from "@/content/site";
import { listEntries, listReports } from "@/lib/content";
import { SITE_URL } from "@/lib/site";
import { LOCALIZED_PATHS, OTHER_LOCALES, localHref } from "@/i18n/config";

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
  const changed: Record<string, string | undefined> = { "/blog": newest(blog), "/changelog": newest(changelog), "/fingerprint-report": newest(listReports()) };
  const pages = ["/", "/features", "/use-cases", "/pricing", "/download", "/docs", "/blog", "/changelog", "/about", "/contact", "/report-abuse", "/check", "/fingerprint-report", "/compare", "/antidetect-browser", "/signup"];
  return [
    ...pages.map((p) => ({ url: url(p), ...(changed[p] ? { lastModified: changed[p] } : {}) })),
    // the translated pages (/ru, /zh …)
    ...OTHER_LOCALES.flatMap((lang) =>
      [...LOCALIZED_PATHS, ...FEATURES.map((f) => `/features/${f.slug}`), ...USE_CASES.map((u) => `/use-cases/${u.slug}`), ...SYSTEMS_SEO.map((o) => `/antidetect-browser/${o.slug}`), ...COMPETITORS.map((c) => `/compare/${c.slug}`), ...docs.map((d) => `/docs/${d.slug}`), ...blog.map((b) => `/blog/${b.slug}`)].map((p) => ({
        url: url(localHref(lang, p)),
      })),
    ),
    ...FEATURES.map((f) => ({ url: url(`/features/${f.slug}`) })),
    ...USE_CASES.map((u) => ({ url: url(`/use-cases/${u.slug}`) })),
    ...COMPETITORS.map((c) => ({ url: url(`/compare/${c.slug}`) })),
    ...SYSTEMS_SEO.map((o) => ({ url: url(`/antidetect-browser/${o.slug}`) })),
    ...docs.map((d) => ({ url: url(`/docs/${d.slug}`) })),
    ...blog.map((b) => ({ url: url(`/blog/${b.slug}`), lastModified: b.date })),
    ...legal.map((l) => ({ url: url(`/${l.slug}`), lastModified: l.date })),
  ];
}
