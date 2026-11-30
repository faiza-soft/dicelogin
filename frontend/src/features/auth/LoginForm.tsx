"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import toast from "react-hot-toast";
import { Lock, Mail } from "lucide-react";
import { api, errorMessage } from "@/lib/api";
import AuthField from "./AuthField";
import SubmitButton from "./SubmitButton";
import { EMAIL_RE } from "./useCooldown";
import { useAfterSignIn } from "./useAfterSignIn";

type FormData = { email: string; password: string };

export default function LoginForm() {
  const done = useAfterSignIn();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ defaultValues: { email: "", password: "" } });

  const onSubmit = async (data: FormData) => {
    try {
      await api("/auth/login", {
        method: "POST",
        body: { email: data.email.trim(), password: data.password },
        noWorkspace: true,
      });
      await done();
    } catch (err) {
      toast.error(errorMessage(err, "Could not log in. Please try again."));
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
        label="Password"
        labelAction={
          <Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">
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
      <SubmitButton busy={isSubmitting} busyText="Logging in…">
        Log in
      </SubmitButton>
    </form>
  );
}
