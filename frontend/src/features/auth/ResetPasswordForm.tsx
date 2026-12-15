"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { KeyRound, Lock, Mail } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import AuthField from "./AuthField";
import CodeButton from "./CodeButton";
import SubmitButton from "./SubmitButton";
import { EMAIL_RE, useCooldown } from "./useCooldown";

type FormData = { email: string; otp: string; password: string; confirm: string };

export default function ResetPasswordForm() {
  const router = useRouter();
  const [sending, setSending] = useState(false);
  const [cooldown, setCooldown] = useCooldown();
  const {
    register,
    handleSubmit,
    getValues,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ defaultValues: { email: "", otp: "", password: "", confirm: "" } });

  const sendCode = async () => {
    if (!(await trigger("email"))) return;
    try {
      setSending(true);
      await api("/auth/password/forgot", {
        method: "POST",
        body: { email: getValues("email").trim() },
        noWorkspace: true,
      });
      toast.success("If that email has an account, a code is on its way.");
      setCooldown(60);
    } catch (err) {
      toast.error(errorMessage(err, "Could not send the code"));
    } finally {
      setSending(false);
    }
  };

  const onSubmit = async (data: FormData) => {
    try {
      await api("/auth/password/reset", {
        method: "POST",
        body: { email: data.email.trim(), otp: data.otp.trim(), password: data.password },
        noWorkspace: true,
      });
      toast.success("Password changed. Log in with your new password.");
      router.push("/login");
    } catch (err) {
      toast.error(errorMessage(err, "Could not reset the password"));
    }
  };

  return (
    <form method="post" onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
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
        trailing={<CodeButton onClick={sendCode} sending={sending} cooldown={cooldown} />}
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
        {...register("confirm", { validate: (v) => v === getValues("password") || "Passwords don't match" })}
      />
      <SubmitButton busy={isSubmitting} busyText="Saving…">
        Set new password
      </SubmitButton>
    </form>
  );
}
