"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

// Light / Dark / System — `.dark` class <html>-এ বসে; পছন্দ localStorage-এ থাকে।
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
      storageKey="dicelogin-theme"
    >
      {children}
    </NextThemesProvider>
  );
}
