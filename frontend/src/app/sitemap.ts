import type { MetadataRoute } from "next";
import { FEATURES, USE_CASES } from "@/content/site";
import { listEntries } from "@/lib/content";
import { SITE_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  const url = (p: string) => `${SITE_URL}${p}`;
  const pages = ["/", "/features", "/use-cases", "/pricing", "/download", "/docs", "/blog", "/changelog", "/about", "/contact", "/report-abuse", "/check", "/signup"];
  return [
    ...pages.map((p) => ({ url: url(p) })),
    ...FEATURES.map((f) => ({ url: url(`/features/${f.slug}`) })),
    ...USE_CASES.map((u) => ({ url: url(`/use-cases/${u.slug}`) })),
    ...listEntries("docs").map((d) => ({ url: url(`/docs/${d.slug}`) })),
    ...listEntries("blog").map((b) => ({ url: url(`/blog/${b.slug}`), lastModified: b.date })),
    ...listEntries("legal").map((l) => ({ url: url(`/${l.slug}`), lastModified: l.date })),
  ];
}
