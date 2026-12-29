import { tr, trn } from "@/i18n/t";
// How a proxy's IP looks to sites: on spam lists, or known as a proxy / VPN (from the proxy check)

/** A short line about the IP, and whether it's a warning; null when nothing is known */
export const reputationNote = (spamLists: string[] | null | undefined, knownProxy?: boolean | null) => {
  if (spamLists == null && !knownProxy) return null;
  const parts: string[] = [];
  if (spamLists?.length) parts.push(trn(spamLists.length, "On {n} spam list: {lists}", "On {n} spam lists: {lists}", { lists: spamLists.join(", ") }));
  else if (spamLists) parts.push(tr("Not on spam lists"));
  if (knownProxy) parts.push(parts.length ? tr("known as a proxy or VPN") : tr("Known as a proxy or VPN"));
  const text = parts.join(" · ");
  return { text, warn: !!spamLists?.length || !!knownProxy };
};

/** The saved "Spamhaus,SpamCop" text → the list ("" = clean, null = not checked) */
export const savedSpamLists = (saved: string | null | undefined) => (saved == null ? null : saved.split(",").filter(Boolean));
