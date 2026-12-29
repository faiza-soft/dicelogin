import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import ThemedImage from "@/components/site/ThemedImage";
import Picture from "@/components/site/Picture";
import { OnThisPage, Prose } from "@/components/site/Prose";
import { CtaBand, PageHero } from "@/components/site/Section";
import DocsNav from "@/features/site/DocsNav";
import { blogPostLd, breadcrumbLd } from "@/lib/seo";
import { formatDate, getLocalEntry, listLocalEntries } from "@/lib/content";
import { localHref, type Locale } from "@/i18n/config";
import { CONTENT_PAGE } from "@/i18n/pages/content";

// The docs and the blog in any of the website's languages (English at /docs, the others at /ru/docs …)

/** The docs' side menu around every docs page */
export async function DocsShell({ lang, children }: { lang: Locale; children: React.ReactNode }) {
  const t = CONTENT_PAGE[lang];
  const docs = await listLocalEntries("docs", lang);
  const sections = [...new Set(docs.map((d) => d.section ?? t.guides))].map((title) => ({
    title,
    items: docs.filter((d) => (d.section ?? t.guides) === title).map((d) => ({ href: localHref(lang, `/docs/${d.slug}`), label: d.title })),
  }));

  return (
    <div className="site-container grid gap-10 py-10 lg:grid-cols-[220px_1fr]">
      <aside className="lg:sticky lg:top-24 lg:h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <Link href={localHref(lang, "/docs")} className="text-sm font-semibold text-foreground tap">
          {t.docsTitle}
        </Link>
        <DocsNav sections={sections} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** /docs */
export async function DocsHome({ lang }: { lang: Locale }) {
  const t = CONTENT_PAGE[lang];
  const docs = await listLocalEntries("docs", lang);
  return (
    <div>
      <h1 className="text-3xl font-semibold text-foreground">{t.docsTitle}</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">{t.docsIntro}</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {docs.map((d) => (
          <Link key={d.slug} href={localHref(lang, `/docs/${d.slug}`)} className="group rounded-xl border border-border bg-card p-5 hover:border-primary/40">
            <p className="text-xs font-medium text-subtle-foreground">{d.section ?? t.guides}</p>
            <h2 className="mt-1 font-semibold text-foreground">{d.title}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{d.description}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
              {t.read} <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}

/** /docs/<slug> */
export async function DocArticle({ lang, slug }: { lang: Locale; slug: string }) {
  const t = CONTENT_PAGE[lang];
  const doc = await getLocalEntry("docs", lang, slug);
  if (!doc) notFound();
  const all = await listLocalEntries("docs", lang);
  const i = all.findIndex((d) => d.slug === slug);
  const prev = all[i - 1];
  const next = all[i + 1];

  return (
    <div className="grid gap-10 xl:grid-cols-[1fr_200px]">
      <article className="min-w-0">
        <JsonLd data={breadcrumbLd([{ name: t.docsCrumb, path: localHref(lang, "/docs") }, { name: doc.title, path: localHref(lang, `/docs/${slug}`) }])} />
        <p className="text-sm font-medium text-primary">{doc.section ?? t.guides}</p>
        <h1 className="mt-1 text-3xl font-semibold text-foreground">{doc.title}</h1>
        {doc.description && <p className="mt-3 text-lg text-muted-foreground">{doc.description}</p>}
        {doc.cover && <Picture src={doc.cover} alt="" width={1424} height={752} priority className="mt-8" />}
        <div className="mt-8">
          <Prose html={doc.html} />
        </div>
        <div className="mt-12 flex justify-between gap-4 border-t border-border pt-6">
          {prev ? (
            <Link href={localHref(lang, `/docs/${prev.slug}`)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
              <ArrowLeft size={14} /> {prev.title}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={localHref(lang, `/docs/${next.slug}`)} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
              {next.title} <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </article>
      <OnThisPage headings={doc.headings} />
    </div>
  );
}

/** /blog */
export async function BlogIndex({ lang }: { lang: Locale }) {
  const t = CONTENT_PAGE[lang];
  const posts = await listLocalEntries("blog", lang);
  return (
    <>
      <PageHero eyebrow={t.blogTitle} title={t.blogHeroTitle} text={t.blogHeroText} />
      <section className="site-container grid gap-5 py-16 md:grid-cols-2">
        {posts.map((p) => (
          <Link key={p.slug} href={localHref(lang, `/blog/${p.slug}`)} className="overflow-hidden rounded-xl border border-border bg-card hover:border-primary/40">
            {p.cover && <ThemedImage src={p.cover} alt="" width={1424} height={752} sizes="(min-width: 768px) 50vw, 100vw" className="h-auto w-full" />}
            <div className="p-6">
              <time className="text-xs text-subtle-foreground">{formatDate(p.date, lang)}</time>
              <h2 className="mt-2 text-lg font-semibold text-foreground">{p.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{p.description}</p>
            </div>
          </Link>
        ))}
      </section>
    </>
  );
}

/** /blog/<slug> */
export async function BlogArticle({ lang, slug }: { lang: Locale; slug: string }) {
  const t = CONTENT_PAGE[lang];
  const post = await getLocalEntry("blog", lang, slug);
  if (!post) notFound();
  const href = localHref(lang, `/blog/${post.slug}`);
  return (
    <>
      <JsonLd data={[blogPostLd({ ...post, path: href }), breadcrumbLd([{ name: t.blogTitle, path: localHref(lang, "/blog") }, { name: post.title, path: href }])]} />
      <article className="site-container max-w-3xl py-14">
        <Link href={localHref(lang, "/blog")} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
          <ArrowLeft size={14} /> {t.blogTitle}
        </Link>
        <time className="mt-8 block text-sm text-subtle-foreground">{formatDate(post.date, lang)}</time>
        <h1 className="mt-2 text-4xl font-semibold text-foreground">{post.title}</h1>
        {post.description && <p className="mt-4 text-lg text-muted-foreground">{post.description}</p>}
        {post.cover && <Picture src={post.cover} alt="" width={1424} height={752} priority className="mt-8" />}
        <div className="mt-10">
          <Prose html={post.html} />
        </div>
      </article>
      <CtaBand lang={lang} />
    </>
  );
}
