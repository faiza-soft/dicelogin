import { ChevronDown } from "lucide-react";
import JsonLd from "@/components/seo/JsonLd";
import { faqLd } from "@/lib/seo";

/** Works without JavaScript (<details>) */
export default function Faq({ items }: { items: { q: string; a: string }[] }) {
  return (
    <>
    <JsonLd data={faqLd(items)} />
    <div className="divide-y divide-border rounded-xl border border-border bg-card">
      {items.map((item) => (
        <details key={item.q} className="group px-5 py-4 [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium text-foreground">
            {item.q}
            <ChevronDown size={18} className="shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
          </summary>
          <p className="mt-3 text-sm leading-6 text-muted-foreground">{item.a}</p>
        </details>
      ))}
    </div>
    </>
  );
}
