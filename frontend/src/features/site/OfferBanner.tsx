import Link from "next/link";
import type { OfferBannerData } from "@/lib/banners";

/** An offer's banner (Admin → Offer banners): the picture, a taller one on phones if set, linking where staff chose */
export default function OfferBanner({ banner, priority = false }: { banner: OfferBannerData; priority?: boolean }) {
  const external = /^https?:\/\//.test(banner.linkUrl);
  const picture = (
    <picture>
      {banner.mobileImageUrl && <source media="(max-width: 640px)" srcSet={banner.mobileImageUrl} />}
      <img
        src={banner.imageUrl}
        alt={banner.alt}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        className="block h-auto w-full transition-transform duration-500 group-hover:scale-[1.01]"
      />
    </picture>
  );
  const className =
    "group block overflow-hidden rounded-2xl border border-border shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-primary";
  return external ? (
    <a href={banner.linkUrl} target="_blank" rel="noopener noreferrer" className={className}>
      {picture}
    </a>
  ) : (
    <Link href={banner.linkUrl} className={className}>
      {picture}
    </Link>
  );
}
