"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { KeyRound, Lock, Mail } from "lucide-react";
import { api, ApiError, errorMessage } from "@/lib/api";
import AuthField from "./AuthField";
import SubmitButton from "./SubmitButton";
import { EMAIL_RE } from "./useCooldown";
import { useAfterSignIn } from "./useAfterSignIn";

type FormData = { email: string; password: string; remember: boolean };

/** "Keep me signed in" also remembers the email for next time (never the password — the browser can save that) */
const EMAIL_KEY = "dicelogin-remembered-email";
const rememberedEmail = () => {
  try {
    return localStorage.getItem(EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
};
const rememberEmail = (email: string | null) => {
  try {
    if (email) localStorage.setItem(EMAIL_KEY, email);
    else localStorage.removeItem(EMAIL_KEY);
  } catch {
    /* storage blocked */
  }
};
type LoginResult = { twoFactorRequired?: boolean; ticket?: string };

export default function LoginForm() {
  const done = useAfterSignIn();
  // after Account → Security → Delete account
  const deleted = useSearchParams().get("deleted") === "1";
  const [ticket, setTicket] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);
  const [remember, setRemember] = useState(true);
  const {
    register,
    handleSubmit,
    setValue,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ defaultValues: { email: "", password: "", remember: true } });

  // the email from last time, if it was kept
  useEffect(() => {
    const email = rememberedEmail();
    if (email) {
      setValue("email", email);
      setFocus("password");
    }
  }, [setValue, setFocus]);

  const onSubmit = async (data: FormData) => {
    try {
      const result = await api<LoginResult>("/auth/login", {
        method: "POST",
        body: { email: data.email.trim(), password: data.password, remember: data.remember },
        noWorkspace: true,
      });
      setRemember(data.remember);
      rememberEmail(data.remember ? data.email.trim() : null);
      if (result.twoFactorRequired && result.ticket) {
        setTicket(result.ticket);
        return;
      }
      await done();
    } catch (err) {
      toast.error(errorMessage(err, "Could not log in. Please try again."));
    }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !code.trim()) return;
    try {
      setVerifying(true);
      const result = await api<{ backupCodesLeft?: number }>("/auth/login/2fa", {
        method: "POST",
        body: { ticket, code: code.trim(), remember },
        noWorkspace: true,
      });
      if (typeof result.backupCodesLeft === "number") toast(`Backup code used. ${result.backupCodesLeft} left.`);
      await done();
    } catch (err) {
      if (err instanceof ApiError && err.code === "2FA_TICKET_EXPIRED") {
        setTicket(null);
        setCode("");
      }
      toast.error(errorMessage(err, "Could not verify the code."));
    } finally {
      setVerifying(false);
    }
  };

  if (ticket) {
    return (
      <form method="post" key="two-factor" onSubmit={submitCode} className="space-y-4" noValidate>
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit code from your authenticator app, or one of your backup codes.
        </p>
        <AuthField
          label="Verification code"
          icon={KeyRound}
          autoComplete="one-time-code"
          autoFocus
          maxLength={12}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <SubmitButton busy={verifying} busyText="Checking…">
          Verify and log in
        </SubmitButton>
        <button
          type="button"
          onClick={() => {
            setTicket(null);
            setCode("");
          }}
          className="w-full text-center text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          Back
        </button>
      </form>
    );
  }

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {deleted && (
        <p role="status" className="rounded-lg border border-border bg-muted px-3 py-2.5 text-sm text-foreground">
          Your account was deleted. We&apos;ve sent a confirmation to your email.
        </p>
      )}
      <AuthField
        label="Email"
        icon={Mail}
        type="email"
        autoComplete="email"
        placeholder="you@company.com"
        autoFocus
        error={errors.email?.message}
        {...register("email", {
          required: "Email is required",
          pattern: { value: EMAIL_RE, message: "Enter a valid email" },
        })}
      />
      <AuthField
        label="Password"
        labelAction={
          <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline tap">
            Forgot password?
          </Link>
        }
        icon={Lock}
        type="password"
        autoComplete="current-password"
        placeholder="Your password"
        error={errors.password?.message}
        {...register("password", { required: "Password is required" })}
      />
      <label className="flex cursor-pointer items-start gap-2.5 text-sm text-foreground">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 rounded-sm accent-primary" {...register("remember")} />
        <span>
          Keep me signed in
          <span className="block text-xs text-muted-foreground">For 30 days on this browser. Untick on a shared computer.</span>
        </span>
      </label>
      <SubmitButton busy={isSubmitting} busyText="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}
