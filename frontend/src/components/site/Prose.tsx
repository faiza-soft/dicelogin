import type { Heading } from "@/lib/markdown";
import CodeBlocks from "./CodeBlocks";

/** Rendered Markdown from our own content files (escaped by lib/markdown) */
export function Prose({ html }: { html: string }) {
  return (
    <>
      <div className="prose-dl" dangerouslySetInnerHTML={{ __html: html }} />
      {html.includes('class="code-block') && <CodeBlocks />}
    </>
  );
}

export function OnThisPage({ headings }: { headings: Heading[] }) {
  if (headings.length < 2) return null;
  return (
    <nav aria-label="On this page" className="sticky top-24 hidden text-sm xl:block">
      <p className="font-semibold text-foreground">On this page</p>
      <ul className="mt-3 space-y-2 border-l border-border">
        {headings.map((h) => (
          <li key={h.id} className={h.level === 3 ? "pl-6" : "pl-3"}>
            <a href={`#${h.id}`} className="text-muted-foreground hover:text-foreground">
              {h.text}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
