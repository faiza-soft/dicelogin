import { Loader2 } from "lucide-react";
import { formatMoney } from "@/lib/money";
import type { Quote } from "./types";

/** The lines of a quote and its total (or why it can't be bought) */
export default function QuoteLines({ quote, error, loading }: { quote: Quote | null; error: string | null; loading: boolean }) {
  if (error) return <p className="text-sm text-destructive">{error}</p>;
  if (!quote) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 size={14} className="animate-spin" /> Working out the price…
      </p>
    );
  }
  return (
    <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"} aria-live="polite">
      <ul className="space-y-1 text-sm">
        {quote.lines.map((l) => (
          <li key={l.label} className="flex justify-between gap-4 text-muted-foreground">
            <span>{l.label}</span>
            <span className="tabular-nums">{formatMoney(l.amount, quote.currency)}</span>
          </li>
        ))}
        {quote.discount > 0 && (
          <li className="flex justify-between gap-4 text-success">
            <span>{quote.discountLabel || `Coupon ${quote.code}`}</span>
            <span className="tabular-nums">−{formatMoney(quote.discount, quote.currency)}</span>
          </li>
        )}
        {quote.creditUsed > 0 && (
          <li className="flex justify-between gap-4 text-success">
            <span>Account credit</span>
            <span className="tabular-nums">−{formatMoney(quote.creditUsed, quote.currency)}</span>
          </li>
        )}
      </ul>
      <p className="mt-3 flex items-baseline justify-between gap-4 border-t border-border pt-3">
        <span className="text-sm font-medium text-foreground">Total</span>
        <span className="text-2xl font-semibold tabular-nums text-foreground">{formatMoney(quote.total, quote.currency)}</span>
      </p>
    </div>
  );
}
