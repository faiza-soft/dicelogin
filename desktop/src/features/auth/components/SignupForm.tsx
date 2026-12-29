"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { KeyRound, Loader2, Lock, Mail } from "lucide-react";
import { getMe, sendOtp, verifySignup } from "@/services/auth.service";
import { useAuth } from "@/provider/authProvider";
import AuthField from "./AuthField";
import { tr } from "@/i18n/t";

type FormData = {
  email: string;
  otp: string;
  password: string;
  agree: boolean;
};

const RESEND_SECONDS = 60;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function SignupForm() {
  const router = useRouter();
  const { setUser } = useAuth();
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ defaultValues: { email: "", otp: "", password: "", agree: false } });

  // "Send code" resend countdown
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const handleSendOtp = async () => {
    if (!(await trigger("email"))) return;
    try {
      setSending(true);
      await sendOtp(getValues("email").trim());
      toast.success(tr("Verification code sent to your email"));
      setCooldown(RESEND_SECONDS);
    } catch (err) {
      const error = err as AxiosError<{ message: string }>;
      toast.error(error.response?.data?.message || tr("Could not send the code"));
    } finally {
      setSending(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    try {
      await verifySignup({ email: data.email.trim(), otp: data.otp.trim(), password: data.password });
      // dashboard layout user দেখে guard করে, তাই আগে user set করতে হবে
      const user = await getMe();
      setUser(user);
      toast.success(tr("Welcome to DiceLogin"));
      router.push("/dashboard");
    } catch (err) {
      const error = err as AxiosError<{ message: string }>;
      toast.error(error.response?.data?.message || tr("Sign up failed"));
    }
  };

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      <AuthField
        label={tr("Email")}
        icon={Mail}
        type="email"
        autoComplete="email"
        placeholder={tr("you@company.com")}
        autoFocus
        error={errors.email?.message}
        {...register("email", {
          required: tr("Email is required"),
          pattern: { value: EMAIL_RE, message: tr("Enter a valid email") },
        })}
      />

      <AuthField
        label={tr("Verification code")}
        icon={KeyRound}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder={tr("6-digit code")}
        error={errors.otp?.message}
        trailing={
          <button
            type="button"
            onClick={handleSendOtp}
            disabled={sending || cooldown > 0}
            className="h-10 shrink-0 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:text-subtle-foreground disabled:hover:bg-card"
          >
            {sending ? tr("Sending…") : cooldown > 0 ? tr("Resend in {cooldown}s", { cooldown }) : tr("Send code")}
          </button>
        }
        {...register("otp", {
          required: tr("Enter the code from your email"),
          pattern: { value: /^\d{6}$/, message: tr("The code has 6 digits") },
        })}
      />

      <AuthField
        label={tr("Password")}
        icon={Lock}
        type="password"
        autoComplete="new-password"
        placeholder={tr("At least 6 characters")}
        error={errors.password?.message}
        {...register("password", {
          required: tr("Password is required"),
          minLength: { value: 6, message: tr("Use at least 6 characters") },
        })}
      />

      <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 rounded-sm accent-primary"
          {...register("agree", { required: tr("Please accept the terms to continue") })}
        />
        <span>
          {tr("I agree to the")} <span className="font-medium text-foreground">{tr("Terms of Service")}</span> {tr("and")}{" "}
          <span className="font-medium text-foreground">{tr("Privacy Policy")}</span>.
        </span>
      </label>
      {errors.agree && <p className="-mt-2 text-xs text-destructive">{errors.agree.message}</p>}

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {isSubmitting && <Loader2 size={16} className="animate-spin" />}
        {isSubmitting ? tr("Creating account…") : tr("Create account")}
      </button>
    </form>
  );
}
