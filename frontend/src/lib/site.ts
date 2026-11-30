export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";

/** Where a signed-in user lands */
export const homeFor = (role?: string | null) =>
  role && role !== "USER" ? "/admin" : "/account";

/** Only same-site paths are allowed as ?next= (no open redirect) */
export const safeNext = (next: string | null | undefined) =>
  next && next.startsWith("/") && !next.startsWith("//") && !next.startsWith("/\\") ? next : null;
