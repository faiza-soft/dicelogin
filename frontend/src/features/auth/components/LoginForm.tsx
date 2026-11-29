"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { getMe, login } from "@/services/auth.service";
import { useAuth } from "@/provider/authProvider";
import { canSavePassword, clearSavedLogin, loadSavedLogin, saveLogin } from "@/lib/savedLogin";
import AuthField from "./AuthField";

type FormData = {
  email: string;
  password: string;
  remember: boolean;
};

export default function LoginForm({ onForgot }: { onForgot?: () => void }) {
  const router = useRouter();
  const { setUser } = useAuth();
  const [passwordSavable, setPasswordSavable] = useState(false);
  const {
    register,
    handleSubmit,
    reset,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<FormData>({ defaultValues: { email: "", password: "", remember: false } });

  // আগে save করা login থাকলে form-এ বসানো
  useEffect(() => {
    let alive = true;
    (async () => {
      const [savable, saved] = await Promise.all([canSavePassword(), loadSavedLogin()]);
      if (!alive) return;
      setPasswordSavable(savable);
      if (saved) {
        reset({ email: saved.email, password: saved.password, remember: true });
        setFocus(saved.password ? "email" : "password");
      }
    })();
    return () => {
      alive = false;
    };
  }, [reset, setFocus]);

  const onSubmit = async (data: FormData) => {
    const email = data.email.trim();
    try {
      await login(email, data.password);
      // সফল login-এর পরেই শুধু save — ভুল password কখনো মনে রাখা হয় না
      if (data.remember) await saveLogin(email, data.password);
      else await clearSavedLogin();
      const user = await getMe();
      setUser(user);
      router.push("/dashboard");
    } catch (err) {
      const error = err as AxiosError<{ message: string }>;
      toast.error(error.response?.data?.message || "Could not log in. Please try again.");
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
          pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: "Enter a valid email" },
        })}
      />

      <AuthField
        label="Password"
        labelAction={
          onForgot && (
            <button type="button" onClick={onForgot} className="text-xs font-medium text-primary hover:underline">
              Forgot password?
            </button>
          )
        }
        icon={Lock}
        type="password"
        autoComplete="current-password"
        placeholder="Your password"
        error={errors.password?.message}
        {...register("password", { required: "Password is required" })}
      />

      <label className="flex items-start gap-2.5 text-sm text-foreground">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 rounded-sm accent-primary" {...register("remember")} />
        <span>
          {passwordSavable ? "Remember email and password" : "Remember my email"}
          <span className="block text-xs text-muted-foreground">
            {passwordSavable
              ? "Saved encrypted on this computer for your Windows account only."
              : "Your password is never stored in the browser."}
          </span>
        </span>
      </label>

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {isSubmitting && <Loader2 size={16} className="animate-spin" />}
        {isSubmitting ? "Logging in…" : "Log in"}
      </button>
    </form>
  );
}
