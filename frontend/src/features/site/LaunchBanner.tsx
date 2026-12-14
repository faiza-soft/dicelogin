import Image from "next/image";
import Link from "next/link";
import { lastFreeDay } from "@/lib/launchOffer";

/**
 * The launch offer's banner (the picture has the offer's last day, 31 December 2026, written in it):
 * shown only while the offer is on, and it opens sign-up
 */
export default function LaunchBanner({ until, priority = false }: { until: string; priority?: boolean }) {
  return (
    <Link
      href="/signup"
      className="group block overflow-hidden rounded-2xl border border-border shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-primary"
    >
      <Image
        src="/images/launch-offer-banner.jpg"
        alt={`Launch offer: everything in DiceLogin is free and unlimited until ${lastFreeDay(until)} — unlimited browser profiles, every feature, cloud sync, automation and API. No credit card needed. Start free.`}
        width={1344}
        height={756}
        sizes="(max-width: 1280px) 100vw, 1216px"
        priority={priority}
        className="h-auto w-full transition-transform duration-500 group-hover:scale-[1.01]"
      />
    </Link>
  );
}
