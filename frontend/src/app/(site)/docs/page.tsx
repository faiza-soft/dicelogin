import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { listEntries } from "@/lib/content";

export const metadata: Metadata = {
  title: "Documentation",
  description: "Guides for DiceLogin profiles, proxies, teams and the Local API.",
};

export const revalidate = 60;

export default async function DocsHome() {
  const docs = await listEntries("docs");
  return (
    <div>
      <h1 className="text-3xl font-semibold text-foreground">Documentation</h1>
      <p className="mt-3 max-w-2xl text-muted-foreground">Everything you need to set up DiceLogin and get the most out of it.</p>
      <div className="mt-10 grid gap-4 sm:grid-cols-2">
        {docs.map((d) => (
          <Link key={d.slug} href={`/docs/${d.slug}`} className="group rounded-xl border border-border bg-card p-5 hover:border-primary/40">
            <p className="text-xs font-medium text-subtle-foreground">{d.section ?? "Guides"}</p>
            <h2 className="mt-1 font-semibold text-foreground">{d.title}</h2>
            <p className="mt-1.5 text-sm text-muted-foreground">{d.description}</p>
            <span className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-primary">
              Read <ArrowRight size={14} className="transition-transform group-hover:translate-x-0.5" />
            </span>
          </Link>
        ))}
      </div>
    </div>
  );
}
