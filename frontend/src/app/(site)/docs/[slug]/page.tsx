import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/seo/JsonLd";
import { breadcrumbLd } from "@/lib/seo";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { OnThisPage, Prose } from "@/components/site/Prose";
import Picture from "@/components/site/Picture";
import { getEntry, listEntries } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

// Admin → Content changes show within a minute
export const revalidate = 60;
export const generateStaticParams = async () => (await listEntries("docs")).map((d) => ({ slug: d.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = await getEntry("docs", (await params).slug);
  return doc ? { title: doc.title, description: doc.description } : {};
}

export default async function DocPage({ params }: Props) {
  const { slug } = await params;
  const doc = await getEntry("docs", slug);
  if (!doc) notFound();
  const all = await listEntries("docs");
  const i = all.findIndex((d) => d.slug === slug);
  const prev = all[i - 1];
  const next = all[i + 1];

  return (
    <div className="grid gap-10 xl:grid-cols-[1fr_200px]">
      <article className="min-w-0">
        <JsonLd data={breadcrumbLd([{ name: "Docs", path: "/docs" }, { name: doc.title, path: `/docs/${slug}` }])} />
        <p className="text-sm font-medium text-primary">{doc.section ?? "Guides"}</p>
        <h1 className="mt-1 text-3xl font-semibold text-foreground">{doc.title}</h1>
        {doc.description && <p className="mt-3 text-lg text-muted-foreground">{doc.description}</p>}
        {doc.cover && <Picture src={doc.cover} alt="" width={1424} height={752} priority className="mt-8" />}
        <div className="mt-8">
          <Prose html={doc.html} />
        </div>
        <div className="mt-12 flex justify-between gap-4 border-t border-border pt-6">
          {prev ? (
            <Link href={`/docs/${prev.slug}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
              <ArrowLeft size={14} /> {prev.title}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link href={`/docs/${next.slug}`} className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
              {next.title} <ArrowRight size={14} />
            </Link>
          )}
        </div>
      </article>
      <OnThisPage headings={doc.headings} />
    </div>
  );
}
