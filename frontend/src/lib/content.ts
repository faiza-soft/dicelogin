import "server-only";
import fs from "node:fs";
import path from "node:path";
import { cache } from "react";
import { API_URL } from "./api";
import { SITE_DATA_TAG } from "./siteData";
import { applyOrder } from "./contentOrder";
import { highlight } from "./highlight";
import { parseMarkdown, type Heading } from "./markdown";
import { LOCALE_TAGS, localHref, type Locale } from "@/i18n/config";

// Website content comes from two places:
//  - the built-in Markdown files in frontend/content/<kind>/<slug>.md (shipped with the site), and
//  - pages written in Admin → Content (the API). A published page there replaces the file with the
//    same slug or adds a new one; a hidden one removes it from the site. Refreshed every minute.

export type ContentKind = "docs" | "blog" | "changelog" | "legal";
export const CONTENT_KINDS: ContentKind[] = ["blog", "docs", "changelog", "legal"];

export type Entry = {
  slug: string;
  title: string;
  description: string;
  date?: string;
  /** docs: section name in the sidebar */
  section?: string;
  /** a picture in public/ (/images/blog-share.jpg) or an uploaded one (https://…) */
  cover?: string;
  order: number;
  html: string;
  headings: Heading[];
};

/** A built-in file before rendering (the admin editor starts a copy from it) */
export type SourceEntry = Omit<Entry, "html" | "headings"> & { body: string };

/** How often pages built from content are refreshed (seconds) */
export const CONTENT_REVALIDATE = 60;

const ROOT = path.join(process.cwd(), "content");
const SLUG_RE = /^[a-z0-9-]+$/;

const render = (src: SourceEntry): Entry => {
  const { body, ...meta } = src;
  const { html, headings } = parseMarkdown(body, { highlight });
  return { ...meta, html, headings };
};

/** The built-in Markdown files of one kind (English; a language's translations are in its folder: docs/ru/…) */
export const readFiles = (kind: ContentKind | "reports", lang: Locale = "en"): SourceEntry[] => {
  const dir = lang === "en" ? path.join(ROOT, kind) : path.join(ROOT, kind, lang);
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md") && SLUG_RE.test(f.replace(/\.md$/, "")))
    .map((f) => {
      const slug = f.replace(/\.md$/, "");
      // no highlighter needed: only the front matter and the body are used here
      const src = fs.readFileSync(path.join(dir, f), "utf8");
      const { meta } = parseMarkdown(src.match(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/)?.[0] ?? "");
      return {
        slug,
        title: meta.title ?? slug,
        description: meta.description ?? "",
        date: meta.date,
        section: meta.section,
        cover: meta.cover,
        order: Number(meta.order ?? 100),
        body: src.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, ""),
      };
    });
};

/** The monthly fingerprint reports, newest first. Files only: test results aren't edited in the admin area */
export const listReports = (): Entry[] =>
  readFiles("reports")
    .sort((a, b) => b.slug.localeCompare(a.slug))
    .map(render);

type ApiPage = {
  slug: string;
  title: string;
  description: string;
  body: string;
  section: string;
  cover: string;
  order: number;
  date: string;
};

/** Pages from Admin → Content; null when the API can't be reached (the files are shown alone) */
const fromApi = async (kind: ContentKind): Promise<{ pages: ApiPage[]; hidden: string[]; order: string[] } | null> => {
  try {
    const res = await fetch(`${API_URL.replace(/\/$/, "")}/public/content/${kind}`, { next: { revalidate: CONTENT_REVALIDATE, tags: [SITE_DATA_TAG] } });
    if (!res.ok) return null;
    const { pages, hidden, order } = (await res.json()) as { pages?: ApiPage[]; hidden?: string[]; order?: string[] };
    return { pages: pages ?? [], hidden: hidden ?? [], order: order ?? [] };
  } catch {
    return null;
  }
};

const sorted = (kind: ContentKind, entries: Entry[], order: string[]) =>
  kind === "blog"
    ? applyOrder(entries, order)
    : kind === "changelog"
      ? // newest first; releases of the same day by version (0-1-6 before 0-1-5)
        entries.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? "") || b.slug.localeCompare(a.slug, "en", { numeric: true }))
      : entries.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

/** All entries — blog in the order set in the admin area (else newest first), changelog newest first, docs and legal by `order` */
export const listEntries = cache(async (kind: ContentKind): Promise<Entry[]> => {
  const bySlug = new Map<string, SourceEntry>(readFiles(kind).map((e) => [e.slug, e]));
  const api = await fromApi(kind);
  for (const slug of api?.hidden ?? []) bySlug.delete(slug);
  for (const p of api?.pages ?? []) {
    if (!SLUG_RE.test(p.slug)) continue;
    bySlug.set(p.slug, {
      slug: p.slug,
      title: p.title,
      description: p.description,
      date: p.date || undefined,
      section: p.section || undefined,
      cover: p.cover || undefined,
      order: p.order,
      body: p.body,
    });
  }
  return sorted(kind, [...bySlug.values()].map(render), api?.order ?? []);
});

export const getEntry = async (kind: ContentKind, slug: string): Promise<Entry | null> =>
  SLUG_RE.test(slug) ? ((await listEntries(kind)).find((e) => e.slug === slug) ?? null) : null;

/** The kinds translated into the website's other languages */
export type LocalKind = "docs" | "blog";

/** Links inside an article stay in its language where the page they lead to is translated (/docs/x → /ru/docs/x) */
const localLinks = (html: string, lang: Locale) => html.replace(/href="(\/[^"]*)"/g, (_, href: string) => `href="${localHref(lang, href)}"`);

/**
 * The entries in a language: the same pages, in the same order, as in English (Admin → Content included),
 * each one translated where its file exists (content/<kind>/<lang>/<slug>.md), else in English
 */
export const listLocalEntries = cache(async (kind: LocalKind, lang: Locale): Promise<Entry[]> => {
  const english = await listEntries(kind);
  if (lang === "en") return english;
  const translated = new Map(readFiles(kind, lang).map((e) => [e.slug, e]));
  return english.map((e) => {
    const t = translated.get(e.slug);
    if (!t) return e;
    const r = render({ ...t, date: e.date, cover: e.cover, order: e.order });
    return { ...r, html: localLinks(r.html, lang) };
  });
});

export const getLocalEntry = async (kind: LocalKind, lang: Locale, slug: string): Promise<Entry | null> =>
  SLUG_RE.test(slug) ? ((await listLocalEntries(kind, lang)).find((e) => e.slug === slug) ?? null) : null;

export const formatDate = (iso?: string, lang: Locale = "en") =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString(lang === "en" ? "en-US" : LOCALE_TAGS[lang], { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }) : "";
