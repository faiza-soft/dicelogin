"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

export default function DocsNav({ sections }: { sections: { title: string; items: { href: string; label: string }[] }[] }) {
  const pathname = usePathname();
  return (
    <nav className="mt-4 space-y-6">
      {sections.map((s) => (
        <div key={s.title}>
          <p className="text-xs font-medium uppercase tracking-wide text-subtle-foreground">{s.title}</p>
          <ul className="mt-2 space-y-0.5">
            {s.items.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  className={cn(
                    "block rounded-md px-2.5 py-1.5 text-sm transition-colors",
                    pathname === i.href ? "bg-primary-soft font-medium text-primary" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {i.label}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}
