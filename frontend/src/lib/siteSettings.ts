import "server-only";
import { CONTACT_EMAIL } from "@/content/site";
import { API_URL } from "./api";

export type SocialNetwork = "x" | "facebook" | "linkedin" | "youtube" | "github" | "discord" | "telegram";
export type PublicSiteSettings = { contactEmail: string; social: Partial<Record<SocialNetwork, string>> };

export const SOCIAL_LABEL: Record<SocialNetwork, string> = {
  x: "X",
  facebook: "Facebook",
  linkedin: "LinkedIn",
  youtube: "YouTube",
  github: "GitHub",
  discord: "Discord",
  telegram: "Telegram",
};

/** Contact address and social links from Admin → Settings (refreshed every 5 minutes); content/site.ts if the API can't be reached */
export async function getSiteSettings(): Promise<PublicSiteSettings> {
  const fallback = { contactEmail: CONTACT_EMAIL, social: {} };
  try {
    const res = await fetch(`${API_URL.replace(/\/$/, "")}/public/site`, { next: { revalidate: 300 } });
    if (!res.ok) return fallback;
    const { contactEmail, social } = (await res.json()) as PublicSiteSettings;
    return { contactEmail: contactEmail || CONTACT_EMAIL, social: social ?? {} };
  } catch {
    return fallback;
  }
}

/** Filled-in social links, in a fixed order */
export const socialLinks = (social: PublicSiteSettings["social"]) =>
  (Object.keys(SOCIAL_LABEL) as SocialNetwork[])
    .filter((n) => /^https?:\/\//i.test(social[n] ?? ""))
    .map((n) => ({ network: n, label: SOCIAL_LABEL[n], href: social[n]! }));
