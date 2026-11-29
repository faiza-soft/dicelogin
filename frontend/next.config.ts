import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Desktop app: static HTML/JS (out/) — Electron নিজের local server থেকে serve করে, Next server লাগে না
  output: "export",
  // /dashboard/profiles → /dashboard/profiles/index.html (static server-এ সরাসরি খোলা যায়)
  trailingSlash: true,
  // dev-এ নিচের "N" route indicator লুকানো — error হলে Next.js তবুও দেখাবে
  devIndicators: false,
  images: {
    // static export-এ image optimization server নেই
    unoptimized: true,
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'www.google.com',
        pathname: '/s2/favicons/**',
      },
    ],
  },
};

export default nextConfig;
