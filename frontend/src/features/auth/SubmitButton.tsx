import { Loader2 } from "lucide-react";

export default function SubmitButton({
  busy,
  children,
  busyText,
}: {
  busy: boolean;
  children: React.ReactNode;
  busyText: string;
}) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="flex h-10 w-full items-center justify-center gap-2 rounded-md bg-primary text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover disabled:opacity-60"
    >
      {busy && <Loader2 size={16} className="animate-spin" />}
      {busy ? busyText : children}
    </button>
  );
}
