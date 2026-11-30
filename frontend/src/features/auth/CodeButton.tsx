/** "Send code" button beside a code field */
export default function CodeButton({
  onClick,
  sending,
  cooldown,
}: {
  onClick: () => void;
  sending: boolean;
  cooldown: number;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={sending || cooldown > 0}
      className="h-10 shrink-0 rounded-md border border-input bg-card px-3 text-sm font-medium text-foreground transition-colors hover:bg-accent disabled:text-subtle-foreground disabled:hover:bg-card"
    >
      {sending ? "Sending…" : cooldown > 0 ? `Resend in ${cooldown}s` : "Send code"}
    </button>
  );
}
