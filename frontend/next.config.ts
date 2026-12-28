import type { NextConfig } from "next";
import { OTHER_LOCALES } from "./src/i18n/config";

// Where a page may load things from. Scripts only from this site ('unsafe-inline': Next puts its own page data in
// inline scripts, and the pages are prerendered, so they can't carry a nonce); requests only to this site and the API.
const dev = process.env.NODE_ENV === "development";
const api = new URL(process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000/api").origin;
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  // pictures in posts, banners and wallets can be on any https address
  `img-src 'self' data: blob: https: ${api}`,
  "font-src 'self' data:",
  `connect-src 'self' ${api}${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  devIndicators: false,
  poweredByHeader: false,
  // The Docker image runs the small standalone server; local `next dev` / `next start` stay as they are
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // The website in other languages: /ru/… is the page at /l/ru/… (see src/i18n/config.ts); /l/… itself isn't an address
  async rewrites() {
    return {
      beforeFiles: [
        { source: `/:lang(${OTHER_LOCALES.join("|")})`, destination: "/l/:lang" },
        { source: `/:lang(${OTHER_LOCALES.join("|")})/:path*`, destination: "/l/:lang/:path*" },
      ],
      afterFiles: [],
      fallback: [],
    };
  },
  async redirects() {
    return [
      { source: "/l/:lang", destination: "/:lang", permanent: true },
      { source: "/l/:lang/:path*", destination: "/:lang/:path*", permanent: true },
    ];
  },
  // Security headers on every page: HTTPS only, never inside another site's frame (account pages),
  // no type guessing, and only the origin sent to other sites
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: csp },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=()" },
        ],
      },
    ];
  },
};

export default nextConfig;
