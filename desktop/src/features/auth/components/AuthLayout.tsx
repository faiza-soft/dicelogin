"use client";

import { useState } from "react";
import { AppWindow, Globe, Layers } from "lucide-react";
import Logo from "@/components/brand/Logo";
import ThemeToggle from "@/components/theme/ThemeToggle";
import { cn } from "@/lib/utils";
import LoginForm from "./LoginForm";
import SignupForm from "./SignupForm";
import ResetPasswordForm from "./ResetPasswordForm";
import { tr } from "@/i18n/t";

type Mode = "login" | "signup" | "reset";

const copy: Record<Mode, { title: string; subtitle: string }> = {
  login: { title: tr("Welcome back"), subtitle: tr("Log in to manage your browser profiles.") },
  signup: { title: tr("Create your account"), subtitle: tr("Separate browser profiles, each with its own proxy.") },
  reset: { title: tr("Reset your password"), subtitle: tr("We'll email you a code to choose a new password.") },
};

// শুধু যা এখন সত্যিই আছে (team / encryption এখনো তৈরি হয়নি — PROJECT_PLAN.md R2)
const highlights = [
  { icon: Layers, text: tr("Isolated profiles") },
  { icon: Globe, text: tr("Proxy per profile") },
  { icon: AppWindow, text: tr("Accounts & start pages") },
];

/**
 * DiceLogin auth — centered card on a dice-pip field.
 * এক card-এর ভেতরে Log in / Sign up segmented switch।
 */
export default function AuthLayout() {
  const [mode, setMode] = useState<Mode>("login");

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-background">
      {/* Background: pip grid + soft brand glow */}
      <div aria-hidden className="bg-pips mask-fade pointer-events-none absolute inset-0" />
      <div
        aria-hidden
        className="pointer-events-none absolute left-1/2 top-1/2 size-[560px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-primary/[0.07] blur-3xl"
      />

      {/* Logo শুধু card-এ — header-এ শুধু theme */}
      <header className="relative flex justify-end px-6 py-5 sm:px-10">
        <ThemeToggle showLabels={false} className="border border-border bg-card/80 backdrop-blur" />
      </header>

      <main className="relative flex flex-1 items-center justify-center px-4 py-8">
        <div className="w-full max-w-[420px]">
          <div className="rounded-xl border border-border bg-card p-7 shadow-xl shadow-black/[0.04] sm:p-8">
            <Logo height={30} priority className="mb-7" />
            <h1 className="text-2xl font-semibold text-foreground">{copy[mode].title}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{copy[mode].subtitle}</p>

            {/* Mode switch (reset-এ লুকানো) */}
            <div hidden={mode === "reset"} role="tablist" className="mt-6 grid grid-cols-2 gap-1 rounded-md bg-muted p-1">
              {(["login", "signup"] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  type="button"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  className={cn(
                    "h-8 rounded-sm text-sm font-medium transition-colors",
                    mode === m ? "bg-card text-foreground shadow-xs" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {m === "login" ? tr("Log in") : tr("Sign up")}
                </button>
              ))}
            </div>

            <div className="mt-6">
              {mode === "login" && <LoginForm onForgot={() => setMode("reset")} />}
              {mode === "signup" && <SignupForm />}
              {mode === "reset" && <ResetPasswordForm onDone={() => setMode("login")} />}
            </div>

            {mode === "reset" ? (
              <p className="mt-6 text-center text-sm text-muted-foreground">
                {tr("Remembered it?")}{" "}
                <button type="button" onClick={() => setMode("login")} className="font-medium text-primary hover:underline">
                  {tr("Back to log in")}
                </button>
              </p>
            ) : (
            <p className="mt-6 text-center text-sm text-muted-foreground">
              {mode === "login" ? tr("New to DiceLogin? ") : tr("Already have an account? ")}
              <button
                type="button"
                onClick={() => setMode(mode === "login" ? "signup" : "login")}
                className="font-medium text-primary hover:underline"
              >
                {mode === "login" ? tr("Create an account") : tr("Log in")}
              </button>
            </p>
            )}
          </div>

          <ul className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-muted-foreground">
            {highlights.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-center gap-1.5">
                <Icon size={14} className="text-primary" />
                {text}
              </li>
            ))}
          </ul>
        </div>
      </main>

      <footer className="relative px-6 py-5 text-center text-xs text-subtle-foreground">
        © {new Date().getFullYear()} DiceLogin
      </footer>
    </div>
  );
}
