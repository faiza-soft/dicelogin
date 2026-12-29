import { SITE_URL } from "@/lib/site";

/** Structured data (schema.org JSON-LD) that search engines read for rich results */

const abs = (path: string) =>
  path.startsWith("http") ? path : `${SITE_URL}${path}`;

export const organizationLd = () => ({
  "@context": "https://schema.org",
  "@type": "Organization",
  "@id": `${SITE_URL}/#organization`,
  name: "DiceLogin",
  url: SITE_URL,
  logo: abs("/icon.png"),
  email: "support@dicelogin.com",
});

export const websiteLd = () => ({
  "@context": "https://schema.org",
  "@type": "WebSite",
  "@id": `${SITE_URL}/#website`,
  name: "DiceLogin",
  url: SITE_URL,
  publisher: { "@id": `${SITE_URL}/#organization` },
});

/** The app itself, with its price range from the live plans */
export const softwareLd = (prices: number[]) => ({
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: "DiceLogin",
  description:
    "Antidetect browser and multi-profile manager. Each profile has its own fingerprint, proxy and cookies, and teams can share profiles safely.",
  url: SITE_URL,
  downloadUrl: abs("/download"),
  applicationCategory: "BusinessApplication",
  operatingSystem: "Windows, macOS, Linux",
  publisher: { "@id": `${SITE_URL}/#organization` },
  offers: {
    "@type": "AggregateOffer",
    priceCurrency: "USD",
    lowPrice: prices.length ? Math.min(...prices) : 0,
    ...(prices.length ? { highPrice: Math.max(...prices) } : {}),
    offerCount: Math.max(1, prices.length),
    url: abs("/pricing"),
  },
});

export const faqLd = (items: { q: string; a: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: items.map((i) => ({
    "@type": "Question",
    name: i.q,
    acceptedAnswer: { "@type": "Answer", text: i.a },
  })),
});

/** Home is added first; pass the rest of the trail, ending with the page itself */
export const breadcrumbLd = (trail: { name: string; path: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: [{ name: "Home", path: "/" }, ...trail].map((t, i) => ({
    "@type": "ListItem",
    position: i + 1,
    name: t.name,
    item: abs(t.path),
  })),
});

export const blogPostLd = (post: {
  slug: string;
  title: string;
  description: string;
  date?: string;
  cover?: string;
  /** the post's address when it isn't /blog/<slug> (a translation: /ru/blog/<slug>) */
  path?: string;
}) => ({
  "@context": "https://schema.org",
  "@type": "BlogPosting",
  headline: post.title,
  description: post.description,
  url: abs(post.path ?? `/blog/${post.slug}`),
  mainEntityOfPage: abs(post.path ?? `/blog/${post.slug}`),
  ...(post.date ? { datePublished: post.date } : {}),
  ...(post.cover ? { image: abs(post.cover) } : {}),
  author: { "@id": `${SITE_URL}/#organization` },
  publisher: { "@id": `${SITE_URL}/#organization` },
});
