import { formatDateTime } from "@/components/common/Panel";
import { cn } from "@/lib/utils";
import type { TicketMessage } from "./types";

/** Conversation, oldest first. `staffView` shows internal notes and who answered. */
export default function Thread({ messages, staffView }: { messages: TicketMessage[]; staffView?: boolean }) {
  return (
    <ol className="space-y-3">
      {messages.map((m) => (
        <li
          key={m.id}
          className={cn(
            "rounded-lg border p-4",
            m.internal
              ? "border-warning/40 bg-warning/5"
              : m.fromStaff
                ? "border-primary/20 bg-primary-soft/60"
                : "border-border bg-card",
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-medium text-foreground">
              {m.fromStaff ? (staffView ? m.authorEmail : "DiceLogin support") : m.authorEmail}
              {m.internal && <span className="ml-2 font-normal text-warning">Internal note — customer can&apos;t see this</span>}
            </span>
            <time className="text-muted-foreground">{formatDateTime(m.createdAt)}</time>
          </div>
          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-foreground">{m.body}</p>
        </li>
      ))}
    </ol>
  );
}
