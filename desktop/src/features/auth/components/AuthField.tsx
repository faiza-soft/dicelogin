"use client";

import { forwardRef, useState } from "react";
import type { LucideIcon } from "lucide-react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

type AuthFieldProps = React.InputHTMLAttributes<HTMLInputElement> & {
  label: string;
  icon?: LucideIcon;
  error?: string;
  /** input-এর ডানে element (যেমন "Send code") */
  trailing?: React.ReactNode;
  /** label লাইনের ডানে ছোট link (যেমন "Forgot password?") */
  labelAction?: React.ReactNode;
};

/** Auth form-এর input: label + icon + error + password show/hide */
const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(function AuthField(
  { label, icon: Icon, error, trailing, labelAction, type = "text", id, className, ...rest },
  ref,
) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === "password";
  const inputId = id ?? rest.name;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={inputId} className="text-sm font-medium text-foreground">
          {label}
        </label>
        {labelAction}
      </div>
      <div className="flex gap-2">
        <div
          className={cn(
            "flex h-10 flex-1 items-center gap-2.5 rounded-md border bg-card px-3 transition-colors",
            "focus-within:border-foreground/40 focus-within:ring-3 focus-within:ring-foreground/[0.06]",
            // error থাকলে focus-এও লাল থাকবে; শুধু focus = নিরপেক্ষ (error-এর সাথে গুলিয়ে না যায়)
            error ? "border-destructive focus-within:border-destructive focus-within:ring-destructive/15" : "border-input",
          )}
        >
          {Icon && <Icon size={16} className="shrink-0 text-subtle-foreground" />}
          <input
            ref={ref}
            id={inputId}
            type={isPassword && visible ? "text" : type}
            aria-invalid={!!error}
            className={cn(
              "h-full w-full bg-transparent text-sm outline-none placeholder:text-subtle-foreground",
              className,
            )}
            {...rest}
          />
          {isPassword && (
            <button
              type="button"
              onClick={() => setVisible((v) => !v)}
              aria-label={visible ? tr("Hide password") : tr("Show password")}
              className="shrink-0 text-subtle-foreground transition-colors hover:text-foreground"
            >
              {visible ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          )}
        </div>
        {trailing}
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </div>
  );
});

export default AuthField;
