import Link from "next/link";
import { listEntries } from "@/lib/content";
import DocsNav from "@/features/site/DocsNav";

export const revalidate = 60;

export default async function DocsLayout({ children }: { children: React.ReactNode }) {
  const docs = await listEntries("docs");
  const sections = [...new Set(docs.map((d) => d.section ?? "Guides"))].map((title) => ({
    title,
    items: docs.filter((d) => (d.section ?? "Guides") === title).map((d) => ({ href: `/docs/${d.slug}`, label: d.title })),
  }));

  return (
    <div className="site-container grid gap-10 py-10 lg:grid-cols-[220px_1fr]">
      <aside className="lg:sticky lg:top-24 lg:h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <Link href="/docs" className="text-sm font-semibold text-foreground tap">
          Documentation
        </Link>
        <DocsNav sections={sections} />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
