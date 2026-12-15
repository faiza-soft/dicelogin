"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Gift, KeyRound, Lock, Mail } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import AuthField from "./AuthField";
import CodeButton from "./CodeButton";
import SubmitButton from "./SubmitButton";
import { EMAIL_RE, useCooldown } from "./useCooldown";
import { useAfterSignIn } from "./useAfterSignIn";
import { forgetReferral, storedReferral } from "@/lib/referral";

type FormData = { email: string; otp: string; password: string; agree: boolean };

const legalLink = "font-medium text-foreground hover:underline";

export default function SignupForm() {
  const done = useAfterSignIn();
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useCooldown();
  // came with a friend's referral link: say what it gives, and send the code with the sign-up
  const [invite, setInvite] = useState<{ code: string; welcomePercent: number } | null>(null);
  useEffect(() => {
    const code = storedReferral();
    if (!code) return;
    api<{ valid: boolean; welcomePercent: number }>(`/public/referral/${encodeURIComponent(code)}`, { noWorkspace: true })
      .then((r) => (r.valid ? setInvite({ code, welcomePercent: r.welcomePercent }) : forgetReferral()))
      .catch(() => undefined);
  }, []);
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ defaultValues: { email: "", otp: "", password: "", agree: false } });

  const sendCode = async () => {
    if (!(await trigger("email"))) return;
    try {
      setSending(true);
      await api("/auth/send-otp", { method: "POST", body: { email: getValues("email").trim() }, noWorkspace: true });
      toast.success("Verification code sent to your email");
      setCooldown(60);
    } catch (err) {
      toast.error(errorMessage(err, "Could not send the code"));
    } finally {
      setSending(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    try {
      await api("/auth/verify-signup", {
        method: "POST",
        body: { email: data.email.trim(), otp: data.otp.trim(), password: data.password, ...(invite ? { ref: invite.code } : {}) },
        noWorkspace: true,
      });
      forgetReferral();
      toast.success("Welcome to DiceLogin");
      await done();
    } catch (err) {
      toast.error(errorMessage(err, "Sign up failed"));
    }
  };

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
      {invite && (
        <p className="flex items-start gap-2 rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-sm text-foreground">
          <Gift size={16} className="mt-0.5 shrink-0 text-primary" />
          <span>
            A friend invited you.
            {invite.welcomePercent > 0 ? ` You get ${invite.welcomePercent}% off your first payment.` : ""}
          </span>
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
        label="Verification code"
        icon={KeyRound}
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        placeholder="6-digit code"
        error={errors.otp?.message}
        trailing={<CodeButton onClick={sendCode} sending={sending} cooldown={cooldown} />}
        {...register("otp", {
          required: "Enter the code from your email",
          pattern: { value: /^\d{6}$/, message: "The code has 6 digits" },
        })}
      />
      <AuthField
        label="Password"
        icon={Lock}
        type="password"
        autoComplete="new-password"
        placeholder="At least 6 characters"
        error={errors.password?.message}
        {...register("password", {
          required: "Password is required",
          minLength: { value: 6, message: "Use at least 6 characters" },
        })}
      />
      <label className="flex items-start gap-2.5 text-sm text-muted-foreground">
        <input
          type="checkbox"
          className="mt-0.5 size-4 shrink-0 rounded-sm accent-primary"
          {...register("agree", { required: "Please accept the terms to continue" })}
        />
        <span>
          I agree to the{" "}
          <Link href="/terms" target="_blank" className={legalLink}>
            Terms of Service
          </Link>
          ,{" "}
          <Link href="/acceptable-use" target="_blank" className={legalLink}>
            Acceptable Use Policy
          </Link>{" "}
          and{" "}
          <Link href="/privacy" target="_blank" className={legalLink}>
            Privacy Policy
          </Link>
          .
        </span>
      </label>
      {errors.agree && <p className="-mt-2 text-xs text-destructive">{errors.agree.message}</p>}
      <SubmitButton busy={isSubmitting} busyText="Creating account…">
        Create account
      </SubmitButton>
    </form>
  );
}
