import type { Locale } from "./config";
import { fmt, plural } from "./format";
import type { Messages } from "./messages/en";

/** A plan's own feature line (staff write them in English) in this language, when it's one of the usual ones */
export const planFeature = (line: string, t: Messages["pricingTable"], lang: Locale) => {
  if (lang === "en") return line;
  const f = t.planFeatures;
  const num = (s: string) => Number(s.replace(/,/g, ""));
  let m: RegExpMatchArray | null;
  if ((m = line.match(/^Up to ([\d,]+) profiles?$/))) return plural(f.upToProfiles, num(m[1]), lang);
  if ((m = line.match(/^([\d,]+) profiles?$/))) return plural(f.profiles, num(m[1]), lang);
  if ((m = line.match(/^Up to ([\d,]+) team members?$/))) return plural(f.upToMembers, num(m[1]), lang);
  if (line === "Every feature, API and automation included") return f.everything;
  if ((m = line.match(/^Cloud sync \(([^)]+)\)$/))) return fmt(f.cloudSync, { size: m[1] });
  if (line === "Email support") return f.emailSupport;
  if (line === "Priority support") return f.prioritySupport;
  return line;
};
