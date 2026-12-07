import { NextResponse, type NextRequest } from "next/server";
import { SITE_URL } from "@/lib/site";

const site = new URL(SITE_URL);

/** One address for search engines: www.dicelogin.com and http:// go to https://dicelogin.com for good (308) */
export function proxy(request: NextRequest) {
  const host = (request.headers.get("x-forwarded-host") ?? request.headers.get("host") ?? "").split(",")[0].trim();
  const proto = (request.headers.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  const isWww = host.toLowerCase() === `www.${site.host}`;
  const isPlainHttp = site.protocol === "https:" && proto === "http" && host === site.host;
  if (!isWww && !isPlainHttp) return NextResponse.next();
  const { pathname, search } = request.nextUrl;
  return NextResponse.redirect(new URL(`${pathname}${search}`, site), 308);
}

export const config = {
  // pages only: Next's own files and the API never come here
  matcher: ["/((?!_next/|api/|favicon.ico).*)"],
};
