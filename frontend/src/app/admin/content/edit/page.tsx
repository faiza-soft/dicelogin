"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import { ArrowLeft, ExternalLink, ImagePlus, Loader2, X } from "lucide-react";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, Panel } from "@/components/common/Panel";
import { Prose } from "@/components/site/Prose";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { parseMarkdown } from "@/lib/markdown";
import { canOpen } from "@/lib/roles";
import { cn } from "@/lib/utils";
import MediaDialog from "@/features/admin/content/MediaDialog";
import { useBuiltIns } from "@/features/admin/content/useBuiltIns";
import { KINDS, STATUS, isKind, pathFor, slugify, today, type Kind, type Page, type Status } from "@/features/admin/content/types";

type Form = {
  kind: Kind;
  slug: string;
  title: string;
  description: string;
  body: string;
  section: string;
  cover: string;
  order: number;
  date: string;
  status: Status;
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

const blank = (kind: Kind): Form => ({
  kind,
  slug: "",
  title: "",
  description: "",
  body: "",
  section: kind === "docs" ? "Guides" : "",
  cover: "",
  order: 100,
  date: kind === "blog" || kind === "changelog" || kind === "legal" ? today() : "",
  status: "draft",
});

function Field({ label, hint, className, children }: { label: string; hint?: string; className?: string; children: React.ReactNode }) {
  return (
    <label className={cn("block space-y-1", className)}>
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="block text-xs text-subtle-foreground">{hint}</span>}
    </label>
  );
}

function Editor() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "content");
  const router = useRouter();
  const params = useSearchParams();
  const kind: Kind = isKind(params.get("kind")) ? (params.get("kind") as Kind) : "blog";
  const id = params.get("id");
  const from = params.get("from");
  const files = useBuiltIns();

  const [loaded, setLoaded] = useState<Form | null>(null);
  const [edits, setEdits] = useState<Form | null>(null);
  const [savedJson, setSavedJson] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [slugEdited, setSlugEdited] = useState(false);
  const [busy, setBusy] = useState(false);
  const [media, setMedia] = useState<"cover" | "body" | null>(null);
  const [view, setView] = useState<"write" | "preview">("write");
  const body = useRef<HTMLTextAreaElement>(null);

  // an existing page comes from the API
  useEffect(() => {
    if (!allowed || !id) return;
    let live = true;
    api<{ page: Page }>(`/admin/content/${id}`)
      .then(({ page }) => {
        if (!live) return;
        setLoaded({
          kind: page.kind,
          slug: page.slug,
          title: page.title,
          description: page.description,
          body: page.body ?? "",
          section: page.section,
          cover: page.cover,
          order: page.order,
          date: page.date,
          status: page.status,
        });
      })
      .catch((err) => live && setError(errorMessage(err)));
    return () => {
      live = false;
    };
  }, [allowed, id]);

  // a copy of a built-in file, or a blank page
  const copy = useMemo<Form | null | undefined>(() => {
    if (id || !from) return undefined;
    if (!files) return null;
    const f = files[kind]?.find((x) => x.slug === from);
    if (!f) return null;
    return {
      kind,
      slug: f.slug,
      title: f.title,
      description: f.description,
      body: f.body,
      section: f.section ?? "",
      cover: f.cover ?? "",
      order: f.order,
      date: f.date ?? "",
      status: "published",
    };
  }, [id, from, files, kind]);
  const base = id ? loaded : copy !== undefined ? copy : blank(kind);
  const form = edits ?? base;
  // a copy of a built-in page counts as unsaved until its first save
  const baseJson = savedJson ?? (id || !from ? JSON.stringify(base) : "");
  const dirty = !!form && JSON.stringify(form) !== baseJson;

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const preview = useMemo(() => (form && view === "preview" ? parseMarkdown(form.body).html : ""), [form, view]);

  if (!allowed) return <NoAccess />;
  if (error) return <ErrorNote message={error} />;
  if (from && !id && files && copy === null) return <ErrorNote message="That built-in page doesn't exist." />;
  if (!form) return <Loading />;

  const slugTouched = !!id || !!from || slugEdited;
  const meta = KINDS.find((k) => k.id === form.kind)!;
  const builtIn = files?.[form.kind]?.some((f) => f.slug === form.slug) ?? false;
  const set = <K extends keyof Form>(k: K, v: Form[K]) =>
    setEdits((f) => {
      const cur = f ?? form;
      return { ...cur, [k]: v, ...(k === "title" && !slugTouched ? { slug: slugify(String(v)) } : {}) };
    });

  const insertAtCursor = (text: string) => {
    const el = body.current;
    const start = el?.selectionStart ?? form.body.length;
    const end = el?.selectionEnd ?? start;
    set("body", form.body.slice(0, start) + text + form.body.slice(end));
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(start + text.length, start + text.length);
    });
  };

  const save = async (status?: Status) => {
    const next = { ...form, ...(status ? { status } : {}) };
    setBusy(true);
    try {
      if (id) {
        await api(`/admin/content/${id}`, { method: "PUT", noWorkspace: true, body: next });
        setEdits(next);
        setSavedJson(JSON.stringify(next));
      } else {
        const res = await api<{ page: Page }>("/admin/content", { method: "POST", noWorkspace: true, body: next });
        setEdits(next);
        setSavedJson(JSON.stringify(next));
        router.replace(`/admin/content/edit?kind=${next.kind}&id=${res.page.id}`);
      }
      toast.success(next.status === "published" ? "Saved. The website shows it within a minute." : `Saved as ${STATUS[next.status].label.toLowerCase()}.`);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
      className="space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <Link href={`/admin/content?kind=${form.kind}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
            <ArrowLeft size={14} /> {meta.label}
          </Link>
          <h2 className="mt-1 truncate text-xl font-semibold text-foreground">{form.title || `New ${meta.one}`}</h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {id && form.status === "published" && (
            <a href={pathFor(form.kind, form.slug)} target="_blank" rel="noreferrer" className="btn-secondary">
              <ExternalLink size={14} /> View
            </a>
          )}
          {form.status !== "published" && (
            <button type="button" onClick={() => void save("published")} disabled={busy} className="btn-secondary">
              Publish
            </button>
          )}
          <button type="submit" disabled={busy || (!dirty && !!id)} className="btn-primary">
            {busy && <Loader2 size={14} className="animate-spin" />} Save
          </button>
        </div>
      </div>

      {from && !id && (
        <p className="rounded-md border border-info/30 bg-info/5 px-4 py-3 text-sm text-foreground">
          You&apos;re editing a copy of the built-in page. When you save it, the website shows your version instead. &ldquo;Undo changes&rdquo; in
          the list brings the built-in one back.
        </p>
      )}

      <div className="grid gap-5 xl:grid-cols-[1fr_320px]">
        <div className="min-w-0 space-y-4">
          <Field label="Title">
            <input required maxLength={160} value={form.title} onChange={(e) => set("title", e.target.value)} className={cn(field, "h-10 text-base")} />
          </Field>
          <Field label="Short description" hint="Under the title, in lists and in search results.">
            <textarea
              rows={2}
              maxLength={300}
              value={form.description}
              onChange={(e) => set("description", e.target.value)}
              className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
            />
          </Field>

          <section className="rounded-lg border border-border bg-card">
            <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2">
              {(["write", "preview"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setView(v)}
                  className={cn("rounded-md px-2.5 py-1 text-sm font-medium pointer-coarse:py-2.5", view === v ? "bg-accent text-foreground" : "text-muted-foreground hover:text-foreground")}
                >
                  {v === "write" ? "Write" : "Preview"}
                </button>
              ))}
              <span className="flex-1" />
              {view === "write" && (
                <button type="button" onClick={() => setMedia("body")} className="btn-secondary h-8">
                  <ImagePlus size={14} /> Picture
                </button>
              )}
            </div>
            {view === "write" ? (
              <textarea
                ref={body}
                value={form.body}
                onChange={(e) => set("body", e.target.value)}
                rows={24}
                spellCheck
                placeholder={"Write in Markdown:\n\n## A heading\n\nA paragraph with **bold**, *italic*, `code` and a [link](https://dicelogin.com).\n\n- a list item\n1. a numbered item\n\n```js\nconsole.log(\"code\");\n```"}
                className="block min-h-[420px] w-full resize-y bg-transparent px-4 py-3 font-mono text-sm leading-6 outline-none"
              />
            ) : (
              <div className="min-h-[420px] px-5 py-4">
                {form.body.trim() ? <Prose html={preview} /> : <p className="text-sm text-muted-foreground">Nothing to preview yet.</p>}
              </div>
            )}
          </section>
          <p className="text-xs text-subtle-foreground">
            Markdown: ## heading, **bold**, *italic*, [link](https://…), ![picture](https://…), - list, 1. list, &gt; note, | tables |, ``` code ```.
          </p>
        </div>

        <aside className="space-y-4">
          <Panel title="Publishing">
            <div className="space-y-4">
              <Field label="Status" hint={STATUS[form.status].hint}>
                <select value={form.status} onChange={(e) => set("status", e.target.value as Status)} className={field}>
                  {(Object.keys(STATUS) as Status[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS[s].label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Address"
                hint={builtIn && !id && !from ? "A built-in page uses this address — publishing replaces it." : `dicelogin.com${pathFor(form.kind, form.slug || "…")}`}
              >
                <input
                  required
                  value={form.slug}
                  pattern="[a-z0-9]+(-[a-z0-9]+)*"
                  title="Lowercase letters, numbers and dashes"
                  maxLength={80}
                  onChange={(e) => {
                    setSlugEdited(true);
                    set("slug", e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"));
                  }}
                  className={cn(field, "font-mono")}
                />
              </Field>
              {form.kind !== "docs" && (
                <Field label={form.kind === "legal" ? "Last updated" : "Date"}>
                  <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)} className={field} />
                </Field>
              )}
              {form.kind === "docs" && (
                <Field label="Sidebar section" hint="Guides with the same section are listed together.">
                  <input value={form.section} maxLength={60} onChange={(e) => set("section", e.target.value)} className={field} list="doc-sections" />
                  <datalist id="doc-sections">
                    {[...new Set((files?.docs ?? []).map((d) => d.section).filter(Boolean))].map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </Field>
              )}
              {(form.kind === "docs" || form.kind === "legal") && (
                <Field label="Position" hint="Smaller numbers come first.">
                  <input type="number" min={0} max={10000} value={form.order} onChange={(e) => set("order", Number(e.target.value))} className={field} />
                </Field>
              )}
            </div>
          </Panel>

          {(form.kind === "blog" || form.kind === "docs") && (
            <Panel title="Cover picture">
              {form.cover ? (
                <div className="relative overflow-hidden rounded-md border border-border">
                  {/* eslint-disable-next-line @next/next/no-img-element -- any picture link */}
                  <img src={form.cover} alt="" className="aspect-video w-full object-cover" />
                  <button
                    type="button"
                    onClick={() => set("cover", "")}
                    aria-label="Remove the cover"
                    className="absolute right-2 top-2 rounded-full bg-background/80 p-1 text-foreground hover:bg-background"
                  >
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No cover.</p>
              )}
              <button type="button" onClick={() => setMedia("cover")} className="btn-secondary mt-3 w-full">
                <ImagePlus size={14} /> {form.cover ? "Change" : "Choose a picture"}
              </button>
            </Panel>
          )}
        </aside>
      </div>

      <MediaDialog
        open={media !== null}
        onOpenChange={(o) => !o && setMedia(null)}
        pickLabel={media === "cover" ? "Use as cover" : "Insert"}
        onPick={(url, name) => (media === "cover" ? set("cover", url) : insertAtCursor(`\n![${name.replace(/[[\]]/g, "")}](${url})\n`))}
      />
    </form>
  );
}

export default function ContentEditorPage() {
  return (
    <Suspense fallback={<Loading />}>
      <Editor />
    </Suspense>
  );
}
