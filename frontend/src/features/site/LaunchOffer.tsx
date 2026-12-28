import ThemedImage from "@/components/site/ThemedImage";
import Link from "next/link";
import { lastFreeDay } from "@/lib/launchOffer";
import { localHref, type Locale } from "@/i18n/config";
import { fmt } from "@/i18n/format";
import { messages } from "@/i18n/messages";

/** The launch offer card: everything free until the date the backend gives */
export default function LaunchOffer({ until, startingPrice, lang = "en" }: { until: string; startingPrice?: number; lang?: Locale }) {
  const t = messages(lang).launchOffer;
  return (
    <div className="relative mx-auto max-w-3xl overflow-hidden rounded-2xl border-2 border-primary bg-card px-6 py-10 text-center sm:px-12">
      <ThemedImage src="/images/launch-offer.jpg" alt="" fill sizes="(max-width: 768px) 100vw, 768px" className="pointer-events-none object-cover opacity-60" aria-hidden />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-card/80" />
      <p className="relative text-sm font-semibold uppercase tracking-wide text-primary">{t.eyebrow}</p>
      <h2 className="relative mt-2 text-3xl font-semibold text-foreground sm:text-4xl">{fmt(t.title, { date: lastFreeDay(until, lang) })}</h2>
      <ul className="relative mx-auto mt-6 grid max-w-xl gap-2 text-left text-sm text-foreground sm:grid-cols-2">
        {t.included.map((f) => (
          <li key={f} className="flex gap-2.5">
            <span className="text-primary">✓</span> {f}
          </li>
        ))}
      </ul>
      <div className="relative mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/signup" className="btn-primary btn-lg">
          {t.create}
        </Link>
        <Link href={localHref(lang, "/download")} className="btn-secondary btn-lg">
          {t.download}
        </Link>
      </div>
      {startingPrice !== undefined && (
        <p className="relative mt-6 text-xs text-muted-foreground">
          {fmt(t.after, { price: startingPrice })}
        </p>
      )}
    </div>
  );
}
