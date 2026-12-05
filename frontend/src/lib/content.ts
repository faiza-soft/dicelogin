import "server-only";
import fs from "node:fs";
import path from "node:path";
import { highlight } from "./highlight";
import { parseMarkdown, type Heading } from "./markdown";

// Markdown files in frontend/content/<kind>/<slug>.md — read at build time.

export type ContentKind = "docs" | "blog" | "changelog" | "legal";

export type Entry = {
  slug: string;
  title: string;
  description: string;
  date?: string;
  /** docs: section name in the sidebar */
  section?: string;
  /** a picture in public/, e.g. /images/blog-share.jpg */
  cover?: string;
  order: number;
  html: string;
  headings: Heading[];
};

const ROOT = path.join(process.cwd(), "content");
const SLUG_RE = /^[a-z0-9-]+$/;

const read = (kind: ContentKind, file: string): Entry => {
  const slug = file.replace(/\.md$/, "");
  const { meta, html, headings } = parseMarkdown(fs.readFileSync(path.join(ROOT, kind, file), "utf8"), { highlight });
  return {
    slug,
    title: meta.title ?? slug,
    description: meta.description ?? "",
    date: meta.date,
    section: meta.section,
    cover: meta.cover,
    order: Number(meta.order ?? 100),
    html,
    headings,
  };
};

/** All entries — blog / changelog newest first, docs and legal by `order` */
export const listEntries = (kind: ContentKind): Entry[] => {
  const dir = path.join(ROOT, kind);
  if (!fs.existsSync(dir)) return [];
  const entries = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".md") && SLUG_RE.test(f.replace(/\.md$/, "")))
    .map((f) => read(kind, f));
  return kind === "blog" || kind === "changelog"
    ? entries.sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""))
    : entries.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));
};

export const getEntry = (kind: ContentKind, slug: string): Entry | null => {
  if (!SLUG_RE.test(slug)) return null;
  const file = `${slug}.md`;
  return fs.existsSync(path.join(ROOT, kind, file)) ? read(kind, file) : null;
};

export const formatDate = (iso?: string) =>
  iso ? new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }) : "";
