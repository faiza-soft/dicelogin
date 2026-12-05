/**
 * The website's address for links in emails. CLIENT_URL lists every allowed origin, comma-separated
 * (e.g. "https://dicelogin.com,http://localhost:17800" — the second is the desktop app), so the links
 * use the first one, without a trailing slash.
 */
export const siteUrl = (): string => {
  const first = (process.env.CLIENT_URL ?? "")
    .split(",")
    .map((s) => s.trim())
    .find(Boolean);
  return (first || "https://dicelogin.com").replace(/\/+$/, "");
};
