import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Picture from "@/components/site/Picture";
import { Prose } from "@/components/site/Prose";
import { formatDate, getEntry, listEntries } from "@/lib/content";

// /terms, /privacy, /acceptable-use, /refund-policy, /cookies, /open-source — content/legal/*.md, or Admin → Content

type Props = { params: Promise<{ legal: string }> };

// Admin → Content changes show within a minute
export const revalidate = 60;
export const generateStaticParams = async () => (await listEntries("legal")).map((e) => ({ legal: e.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await getEntry("legal", (await params).legal);
  return page ? { title: page.title, description: page.description } : {};
}

export default async function LegalPage({ params }: Props) {
  const page = await getEntry("legal", (await params).legal);
  if (!page) notFound();
  return (
    <article className="site-container max-w-3xl py-14">
      <h1 className="text-4xl font-semibold text-foreground">{page.title}</h1>
      {page.date && <p className="mt-3 text-sm text-subtle-foreground">Last updated {formatDate(page.date)}</p>}
      <Picture src="/images/legal.jpg" alt="" width={1568} height={672} priority className="mt-8" />
      <div className="mt-10">
        <Prose html={page.html} />
      </div>
    </article>
  );
}
