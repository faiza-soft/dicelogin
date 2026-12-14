import "server-only";
import { API_URL } from "./api";
import { SITE_DATA_TAG } from "./siteData";

/** An offer banner staff set in Admin → Offer banners */
export type OfferBannerData = {
  id: string;
  /** a website path (/images/…) or a full link */
  imageUrl: string;
  /** a taller picture for phones; empty = the wide one */
  mobileImageUrl: string;
  alt: string;
  linkUrl: string;
  endsAt: string | null;
};

/** The banners showing now on one page, first first (refreshed every minute and when staff save one); none if the API can't be reached */
export async function getBanners(page: "home" | "pricing"): Promise<OfferBannerData[]> {
  try {
    const res = await fetch(`${API_URL.replace(/\/$/, "")}/public/banners?page=${page}`, { next: { revalidate: 60, tags: [SITE_DATA_TAG] } });
    if (!res.ok) return [];
    const { banners } = (await res.json()) as { banners?: OfferBannerData[] };
    // the page may be cached a little past a banner's end
    return (banners ?? []).filter((b) => !b.endsAt || new Date(b.endsAt).getTime() > Date.now());
  } catch {
    return [];
  }
}
