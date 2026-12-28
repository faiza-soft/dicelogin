import Link from "next/link";
import { localHref, type Locale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import { cn } from "@/lib/utils";

/** Page intro at the top of website pages */
export function PageHero({
  eyebrow,
  title,
  text,
  children,
  className,
}: {
  eyebrow?: string;
  title: string;
  text?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("relative overflow-hidden border-b border-border", className)}>
      <div aria-hidden className="bg-pips mask-fade pointer-events-none absolute inset-0 opacity-70" />
      <div className="site-container relative py-16 text-center sm:py-20">
        {eyebrow && <p className="text-sm font-semibold text-primary">{eyebrow}</p>}
        <h1 className="mx-auto mt-3 max-w-3xl text-4xl font-semibold text-foreground sm:text-5xl">{title}</h1>
        {text && <p className="mx-auto mt-5 max-w-2xl text-lg text-muted-foreground">{text}</p>}
        {children && <div className="mt-8">{children}</div>}
      </div>
    </section>
  );
}

export function SectionTitle({ eyebrow, title, text, className }: { eyebrow?: string; title: string; text?: string; className?: string }) {
  return (
    <div className={cn("mx-auto max-w-2xl text-center", className)}>
      {eyebrow && <p className="text-sm font-semibold text-primary">{eyebrow}</p>}
      <h2 className="mt-2 text-3xl font-semibold text-foreground sm:text-4xl">{title}</h2>
      {text && <p className="mt-4 text-base text-muted-foreground">{text}</p>}
    </div>
  );
}

/** "Start free" band at the bottom of pages */
export function CtaBand({ title, text, lang = "en" }: { title?: string; text?: string; lang?: Locale }) {
  const t = messages(lang).cta;
  return (
    <section className="site-container py-20">
      <div className="relative overflow-hidden rounded-2xl border border-border bg-card px-6 py-14 text-center sm:px-12">
        <div aria-hidden className="bg-pips mask-fade pointer-events-none absolute inset-0" />
        <div aria-hidden className="pointer-events-none absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full bg-primary/10 blur-3xl" />
        <h2 className="relative text-3xl font-semibold text-foreground">{title ?? t.title}</h2>
        <p className="relative mx-auto mt-3 max-w-xl text-muted-foreground">{text ?? t.text}</p>
        <div className="relative mt-8 flex flex-wrap justify-center gap-3">
          <Link href="/signup" className="btn-primary btn-lg">
            {t.create}
          </Link>
          <Link href={localHref(lang, "/download")} className="btn-secondary btn-lg">
            {t.download}
          </Link>
        </div>
      </div>
    </section>
  );
}
