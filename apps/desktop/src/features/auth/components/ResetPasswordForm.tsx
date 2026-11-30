"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { KeyRound, Loader2, Lock, Mail } from "lucide-react";
import { forgotPassword, resetPassword } from "@/services/auth.service";
import AuthField from "./AuthField";

type FormData = { email: string; otp: string; password: string; confirm: string };

const RESEND_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Forgot password: email-এ code → নতুন password। সফল হলে login-এ ফেরত। */
export default function ResetPasswordForm({ onDone }: { onDone: (email: string) => void }) {
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ defaultValues: { email: "", otp: "", password: "", confirm: "" } });

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendCode = async () => {
    if (!(await trigger("email"))) return;
    try {
      setSending(true);
      await forgotPassword(getValues("email").trim());
      toast.success("If that email has an account, a code is on its way.");
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || "Could not send the code");
    } finally {
      setSending(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    try {
      await resetPassword({ email: data.email.trim(), otp: data.otp.trim(), password: data.password });
      toast.success("Password changed. Log in with your new password.");
      onDone(data.email.trim());
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || "Could not reset the password");
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
        label="Reset code"
        icon={KeyRound}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="6-digit code"
        error={errors.otp?.message}
        trailing={
          <button
            type="button"
            onClick={sendCode}
            disabled={sending || cooldown > 0}
            className="h-10 shrink-0 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:text-subtle-foreground disabled:hover:bg-card"
          >
            {sending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Send code"}
          </button>
        }
        {...register("otp", {
          required: "Enter the code from your email",
          pattern: { value: /^\d{6}$/, message: "The code has 6 digits" },
        })}
      />

      <AuthField
        label="New password"
        icon={Lock}
        type="password"
        autoComplete="new-password"
        placeholder="At least 6 characters"
        error={errors.password?.message}
        {...register("password", {
          required: "Choose a new password",
          minLength: { value: 6, message: "Use at least 6 characters" },
        })}
      />

      <AuthField
        label="Confirm new password"
        icon={Lock}
        type="password"
        autoComplete="new-password"
        placeholder="Type it again"
        error={errors.confirm?.message}
        {...register("confirm", {
          validate: (v) => v === getValues("password") || "Passwords don't match",
        })}
      />

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {isSubmitting && <Loader2 size={16} className="animate-spin" />}
        {isSubmitting ? "Saving…" : "Set new password"}
      </button>
    </form>
  );
}
