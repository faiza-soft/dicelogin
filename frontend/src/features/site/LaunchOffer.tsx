import ThemedImage from "@/components/site/ThemedImage";
import Link from "next/link";
import { lastFreeDay } from "@/lib/launchOffer";

const INCLUDED = [
  "Unlimited profiles",
  "Unlimited team members",
  "Every feature: protection, proxies, cloud sync, API and automation",
  "No payment details needed",
];

/** The launch offer card: everything free until the date the backend gives */
export default function LaunchOffer({ until, startingPrice }: { until: string; startingPrice?: number }) {
  return (
    <div className="relative mx-auto max-w-3xl overflow-hidden rounded-2xl border-2 border-primary bg-card px-6 py-10 text-center sm:px-12">
      <ThemedImage src="/images/launch-offer.jpg" alt="" fill sizes="(max-width: 768px) 100vw, 768px" className="pointer-events-none object-cover opacity-60" aria-hidden />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-card/80" />
      <p className="relative text-sm font-semibold uppercase tracking-wide text-primary">Launch offer</p>
      <h2 className="relative mt-2 text-3xl font-semibold text-foreground sm:text-4xl">Everything free until {lastFreeDay(until)}</h2>
      <ul className="relative mx-auto mt-6 grid max-w-xl gap-2 text-left text-sm text-foreground sm:grid-cols-2">
        {INCLUDED.map((f) => (
          <li key={f} className="flex gap-2.5">
            <span className="text-primary">✓</span> {f}
          </li>
        ))}
      </ul>
      <div className="relative mt-8 flex flex-wrap justify-center gap-3">
        <Link href="/signup" className="btn-primary btn-lg">
          Create free account
        </Link>
        <Link href="/download" className="btn-secondary btn-lg">
          Download
        </Link>
      </div>
      {startingPrice !== undefined && (
        <p className="relative mt-6 text-xs text-muted-foreground">
          After the offer, plans start at ${startingPrice}/month — with every feature in every plan. Your profiles stay.
        </p>
      )}
    </div>
  );
}
