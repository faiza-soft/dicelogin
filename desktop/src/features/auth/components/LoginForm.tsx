"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Loader2, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { getMe, login, loginTwoFactor } from "@/services/auth.service";
import { useAuth } from "@/provider/authProvider";
import { canSavePassword, clearSavedLogin, loadSavedLogin, saveLogin } from "@/lib/savedLogin";
import AuthField from "./AuthField";
import { tr } from "@/i18n/t";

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

  // Two-step sign-in: password ঠিক হলে ticket আসে, তারপর code
  const [ticket, setTicket] = useState<{ value: string; data: FormData } | null>(null);
  const [code, setCode] = useState("");
  const [verifying, setVerifying] = useState(false);

  const finish = async (data: FormData) => {
    const email = data.email.trim();
    // সফল login-এর পরেই শুধু save — ভুল password কখনো মনে রাখা হয় না
    if (data.remember) await saveLogin(email, data.password);
    else await clearSavedLogin();
    const user = await getMe();
    setUser(user);
    router.push("/dashboard");
  };

  const onSubmit = async (data: FormData) => {
    try {
      const result = await login(data.email.trim(), data.password);
      if (result.twoFactorRequired && result.ticket) {
        setTicket({ value: result.ticket, data });
        return;
      }
      await finish(data);
    } catch (err) {
      const error = err as AxiosError<{ message: string }>;
      toast.error(error.response?.data?.message || tr("Could not log in. Please try again."));
    }
  };

  const submitCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticket || !code.trim()) return;
    try {
      setVerifying(true);
      const result = await loginTwoFactor(ticket.value, code.trim());
      if (typeof result.backupCodesLeft === "number") {
        toast(tr("Backup code used. {backupCodesLeft} left.", { backupCodesLeft: result.backupCodesLeft }));
      }
      await finish(ticket.data);
    } catch (err) {
      const error = err as AxiosError<{ message: string; error?: { code?: string } }>;
      if (error.response?.data?.error?.code === "2FA_TICKET_EXPIRED") {
        setTicket(null);
        setCode("");
      }
      toast.error(error.response?.data?.message || tr("Could not verify the code."));
    } finally {
      setVerifying(false);
    }
  };

  if (ticket) {
    return (
      <form key="two-factor" onSubmit={submitCode} className="space-y-4" noValidate>
        <p className="text-sm text-muted-foreground">
          {tr("Enter the 6-digit code from your authenticator app, or one of your backup codes.")}
        </p>
        <AuthField
          label={tr("Verification code")}
          icon={KeyRound}
          inputMode="text"
          autoComplete="one-time-code"
          autoFocus
          maxLength={12}
          placeholder="123456"
          value={code}
          onChange={(e) => setCode(e.target.value)}
        />
        <button
          type="submit"
          disabled={verifying || !code.trim()}
          className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
        >
          {verifying && <Loader2 size={16} className="animate-spin" />}
          {verifying ? tr("Checking…") : tr("Verify and log in")}
        </button>
        <button
          type="button"
          onClick={() => {
            setTicket(null);
            setCode("");
          }}
          className="w-full text-center text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          {tr("Back")}
        </button>
      </form>
    );
  }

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
          pattern: { value: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, message: tr("Enter a valid email") },
        })}
      />

      <AuthField
        label={tr("Password")}
        labelAction={
          onForgot && (
            <button type="button" onClick={onForgot} className="text-xs font-medium text-primary hover:underline">
              {tr("Forgot password?")}
            </button>
          )
        }
        icon={Lock}
        type="password"
        autoComplete="current-password"
        placeholder={tr("Your password")}
        error={errors.password?.message}
        {...register("password", { required: tr("Password is required") })}
      />

      <label className="flex items-start gap-2.5 text-sm text-foreground">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 rounded-sm accent-primary" {...register("remember")} />
        <span>
          {passwordSavable ? tr("Remember email and password") : tr("Remember my email")}
          <span className="block text-xs text-muted-foreground">
            {passwordSavable
              ? tr("Saved encrypted on this computer for your Windows account only.")
              : tr("Your password is never stored in the browser.")}
          </span>
        </span>
      </label>

      <button
        type="submit"
        disabled={isSubmitting}
        className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
      >
        {isSubmitting && <Loader2 size={16} className="animate-spin" />}
        {isSubmitting ? tr("Logging in…") : tr("Log in")}
      </button>
    </form>
  );
}
