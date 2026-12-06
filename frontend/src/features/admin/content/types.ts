import { API_URL } from "@/lib/api";

export type Kind = "blog" | "docs" | "changelog" | "legal";
export type Status = "draft" | "published" | "hidden";

export const KINDS: { id: Kind; label: string; one: string }[] = [
  { id: "blog", label: "Blog", one: "post" },
  { id: "docs", label: "Docs", one: "guide" },
  { id: "changelog", label: "Changelog", one: "release note" },
  { id: "legal", label: "Legal pages", one: "legal page" },
];
export const isKind = (v: string | null): v is Kind => !!v && KINDS.some((k) => k.id === v);

/** A page written in Admin → Content */
export type Page = {
  id: string;
  kind: Kind;
  slug: string;
  title: string;
  description: string;
  section: string;
  cover: string;
  order: number;
  date: string;
  status: Status;
  updatedBy: string;
  updatedAt: string;
  body?: string;
};

/** A built-in Markdown file of the website (GET /builtin-content) */
export type BuiltIn = {
  slug: string;
  title: string;
  description: string;
  date?: string;
  section?: string;
  cover?: string;
  order: number;
  body: string;
};
export type BuiltIns = Record<Kind, BuiltIn[]>;

export const STATUS: Record<Status, { label: string; tone: "success" | "neutral" | "warning"; hint: string }> = {
  published: { label: "Published", tone: "success", hint: "Shown on the website." },
  draft: { label: "Draft", tone: "neutral", hint: "Not shown. A built-in page with the same address stays on the site." },
  hidden: { label: "Hidden", tone: "warning", hint: "Removed from the website, the built-in page too." },
};

/** Where the page is on the website */
export const pathFor = (kind: Kind, slug: string) =>
  kind === "blog" ? `/blog/${slug}` : kind === "docs" ? `/docs/${slug}` : kind === "changelog" ? "/changelog" : `/${slug}`;

export const mediaUrl = (id: string) => `${API_URL.replace(/\/$/, "")}/public/media/${id}`;

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/[\s_]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 80);

export const today = () => new Date().toISOString().slice(0, 10);
