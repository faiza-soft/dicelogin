"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Check, Globe } from "lucide-react";
import { LOCALES, LOCALE_NAMES, LOCALE_TAGS, switchHref, type Locale } from "@/i18n/config";
import { cn } from "@/lib/utils";

/** The website's language: the same page in another language (or that language's home page) */
export default function LanguagePicker({ lang, path, label }: { lang: Locale; path: string; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    const onClick = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 items-center gap-1.5 rounded-md px-2.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground pointer-coarse:h-11"
      >
        <Globe size={16} />
        <span className="uppercase">{lang}</span>
      </button>
      {open && (
        <ul className="absolute right-0 top-full z-50 mt-1 min-w-44 rounded-lg border border-border bg-popover p-1 shadow-lg max-lg:bottom-full max-lg:top-auto max-lg:mb-1">
          {LOCALES.map((l) => (
            <li key={l}>
              <Link
                href={switchHref(path, l)}
                hrefLang={LOCALE_TAGS[l]}
                lang={LOCALE_TAGS[l]}
                onClick={() => setOpen(false)}
                className={cn(
                  "flex items-center justify-between gap-3 rounded-md px-3 py-2 text-sm hover:bg-accent",
                  l === lang ? "font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                {LOCALE_NAMES[l]}
                {l === lang && <Check size={14} className="text-primary" />}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
