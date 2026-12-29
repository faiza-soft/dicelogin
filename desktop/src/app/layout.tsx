import type { Metadata } from "next";
import { Geist, Geist_Mono, Poppins } from "next/font/google";
import "./globals.css";
import { Toaster } from "react-hot-toast";
import { cn } from "@/lib/utils";
import { AuthProvider } from "@/provider/authProvider";
import { ThemeProvider } from "@/provider/themeProvider";
import { TooltipProvider } from "@/components/ui/tooltip";
import LangGate from "@/i18n/LangGate";

// UI text — পরিষ্কার, ছোট size-এ পড়তে সহজ
const geistSans = Geist({ subsets: ["latin"], variable: "--font-geist-sans" });
// ID, User-Agent, IP, code
const geistMono = Geist_Mono({ subsets: ["latin"], variable: "--font-geist-mono" });
// Heading ও brand — logo-র geometric wordmark-এর সাথে মেলে
const poppins = Poppins({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-poppins",
});

export const metadata: Metadata = {
  title: { default: "DiceLogin", template: "%s · DiceLogin" },
  description: "DiceLogin — multi-profile browser management for teams.",
  applicationName: "DiceLogin",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // next-themes <html>-এ class বসায়, তাই suppressHydrationWarning দরকার
    <html
      lang="en"
      suppressHydrationWarning
      className={cn("h-full antialiased", geistSans.variable, geistMono.variable, poppins.variable)}
    >
      <body className="flex h-full flex-col">
        <ThemeProvider>
          <LangGate>
            <AuthProvider>
              <Toaster
                position="top-right"
                toastOptions={{
                  className: "!bg-popover !text-popover-foreground !border !border-border !shadow-lg !text-sm",
                  success: { iconTheme: { primary: "var(--success)", secondary: "var(--popover)" } },
                  error: { iconTheme: { primary: "var(--primary)", secondary: "var(--popover)" } },
                }}
              />
              <TooltipProvider delayDuration={100}>{children}</TooltipProvider>
            </AuthProvider>
          </LangGate>
        </ThemeProvider>
      </body>
    </html>
  );
}
