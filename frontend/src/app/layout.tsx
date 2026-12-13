import type { Metadata } from "next";
import { Geist, Geist_Mono, Poppins } from "next/font/google";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/provider/authProvider";
import { ThemeProvider } from "@/provider/themeProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import ReferralCapture from "@/features/referral/ReferralCapture";
import { SITE_URL } from "@/lib/site";

const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
// code only, mostly further down the page — not preloaded, so it never delays the first paint
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono", preload: false });
const poppins = Poppins({ subsets: ["latin"], weight: ["500", "600", "700"], variable: "--font-poppins" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "DiceLogin — antidetect browser for teams", template: "%s · DiceLogin" },
  description:
    "Antidetect browser for Windows, macOS and Linux. Run many browser profiles, each with its own fingerprint, proxy and cookies, and share them safely with your team.",
  // every page names its own address as the one to index ("./" = this page's path on SITE_URL)
  alternates: { canonical: "./" },
  applicationName: "DiceLogin",
  openGraph: { siteName: "DiceLogin", type: "website" },
  // Google Search Console owns dicelogin.com through this tag — keep it
  verification: { google: "5e55hSufQEIwKh9xBMf5PArU3_H5soxmrinvIYAaxYI" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("antialiased", geistSans.variable, geistMono.variable, poppins.variable)}
    >
      <body className="flex min-h-screen flex-col">
        <ThemeProvider>
          <AuthProvider>
            <Toaster
              position="top-right"
              toastOptions={{
                className: "!bg-popover !text-popover-foreground !border !border-border !shadow-lg !text-sm",
                success: { iconTheme: { primary: "var(--success)", secondary: "var(--popover)" } },
                error: { iconTheme: { primary: "var(--primary)", secondary: "var(--popover)" } },
              }}
            />
            <ReferralCapture />
            <TooltipProvider delayDuration={100}>{children}</TooltipProvider>
          </AuthProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
