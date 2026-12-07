import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import JsonLd from "@/components/seo/JsonLd";
import { blogPostLd, breadcrumbLd } from "@/lib/seo";
import { ArrowLeft } from "lucide-react";
import { Prose } from "@/components/site/Prose";
import Picture from "@/components/site/Picture";
import { CtaBand } from "@/components/site/Section";
import { formatDate, getEntry, listEntries } from "@/lib/content";

type Props = { params: Promise<{ slug: string }> };

// Admin → Content changes show within a minute
export const revalidate = 60;
export const generateStaticParams = async () => (await listEntries("blog")).map((p) => ({ slug: p.slug }));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const post = await getEntry("blog", (await params).slug);
  return post
    ? {
        title: post.title,
        description: post.description,
        openGraph: { type: "article", publishedTime: post.date, ...(post.cover ? { images: [post.cover] } : {}) },
      }
    : {};
}

export default async function BlogPost({ params }: Props) {
  const post = await getEntry("blog", (await params).slug);
  if (!post) notFound();
  return (
    <>
      <JsonLd data={[blogPostLd(post), breadcrumbLd([{ name: "Blog", path: "/blog" }, { name: post.title, path: `/blog/${post.slug}` }])]} />
      <article className="site-container max-w-3xl py-14">
        <Link href="/blog" className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground tap">
          <ArrowLeft size={14} /> Blog
        </Link>
        <time className="mt-8 block text-sm text-subtle-foreground">{formatDate(post.date)}</time>
        <h1 className="mt-2 text-4xl font-semibold text-foreground">{post.title}</h1>
        {post.description && <p className="mt-4 text-lg text-muted-foreground">{post.description}</p>}
        {post.cover && <Picture src={post.cover} alt="" width={1424} height={752} priority className="mt-8" />}
        <div className="mt-10">
          <Prose html={post.html} />
        </div>
      </article>
      <CtaBand />
    </>
  );
}
