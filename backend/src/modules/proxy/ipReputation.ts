// Is a proxy's IP on a spam list? Sites (and Google, Facebook…) distrust IPs that spam lists name, so a
// "clean" check before using a proxy saves accounts. Asked over DNS (DNSBL): 4.3.2.1.zen.spamhaus.org
// answers 127.0.0.x when 1.2.3.4 is listed, and "not found" when it isn't.
import dns from "dns/promises";
import net from "net";

export const SPAM_LISTS = [
  { name: "Spamhaus", zone: "zen.spamhaus.org" },
  { name: "SpamCop", zone: "bl.spamcop.net" },
  { name: "Barracuda", zone: "b.barracudacentral.org" },
  { name: "UCEPROTECT", zone: "dnsbl-1.uceprotect.net" },
  { name: "PSBL", zone: "psbl.surriel.com" },
] as const;

export type Resolve4 = (name: string) => Promise<string[]>;

const withTimeout = <T>(p: Promise<T>, ms: number) =>
  Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

/**
 * The spam lists that name this IP, and how many lists answered. Only IPv4 (the lists hardly cover IPv6).
 * An answer outside 127.0.0.0/24 (Spamhaus says 127.255.255.x when it won't answer a public DNS server)
 * counts as no answer, never as listed.
 */
export const spamListsFor = async (ip: string, resolve4: Resolve4 = (n) => dns.resolve4(n), timeoutMs = 3000) => {
  if (net.isIP(ip) !== 4) return { listed: [] as string[], checked: 0 };
  const reversed = ip.split(".").reverse().join(".");
  const answers = await Promise.all(
    SPAM_LISTS.map(async (l) => {
      try {
        const addrs = await withTimeout(resolve4(`${reversed}.${l.zone}`), timeoutMs);
        const listed = addrs.some((a) => /^127\.0\.0\.\d+$/.test(a));
        return listed ? { name: l.name, state: "listed" as const } : { name: l.name, state: "unknown" as const };
      } catch (err) {
        const code = (err as { code?: string }).code;
        return { name: l.name, state: code === "ENOTFOUND" || code === "ENODATA" ? ("clean" as const) : ("unknown" as const) };
      }
    }),
  );
  return {
    listed: answers.filter((a) => a.state === "listed").map((a) => a.name),
    checked: answers.filter((a) => a.state !== "unknown").length,
  };
};
