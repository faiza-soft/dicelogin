"use client";

import { ChevronLeft, ChevronRight, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

export const PER_PAGE_OPTIONS = [10, 20, 50, 100] as const;

export type PaginationProps = {
  page: number;
  pages: number;
  total: number;
  perPage: number;
  onPage: (page: number) => void;
  onPerPage: (perPage: number) => void;
  busy?: boolean;
  className?: string;
};

/** 1 … 4 5 [6] 7 8 … 20 */
export const pageList = (page: number, pages: number): (number | "…")[] => {
  if (pages <= 7) return Array.from({ length: pages }, (_, i) => i + 1);
  const around = [page - 1, page, page + 1].filter((p) => p > 1 && p < pages);
  const list: (number | "…")[] = [1];
  if (around[0] > 2) list.push("…");
  list.push(...around);
  if (around[around.length - 1] < pages - 1) list.push("…");
  list.push(pages);
  return list;
};

/** The footer row of a table card: "21–40 of 1,240 · Per page [20] · ‹ 1 2 3 … 62 ›" — put it inside the card, last */
export default function Pagination({ page, pages, total, perPage, onPage, onPerPage, busy, className }: PaginationProps) {
  if (total === 0) return null;
  const from = (page - 1) * perPage + 1;
  const to = Math.min(page * perPage, total);
  const btn = "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm disabled:opacity-40";

  return (
    <nav
      aria-label={tr("Pages")}
      className={cn("flex flex-wrap items-center justify-between gap-3 border-t border-border bg-card px-4 py-2.5 text-sm", className)}
    >
      <div className="flex items-center gap-3 text-muted-foreground">
        <span>
          {tr("{from}–{to} of {total}", { from: from.toLocaleString(), to: to.toLocaleString(), total: total.toLocaleString() })}
        </span>
        <label className="flex items-center gap-1.5">
          <span>{tr("Per page")}</span>
          <select
            value={perPage}
            onChange={(e) => onPerPage(Number(e.target.value))}
            className="h-8 rounded-md border border-input bg-card px-2 text-sm text-foreground outline-none focus:border-foreground/40"
          >
            {PER_PAGE_OPTIONS.map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {busy && <Loader2 size={14} className="animate-spin" />}
      </div>

      {pages > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" aria-label={tr("Previous page")} disabled={page <= 1} onClick={() => onPage(page - 1)} className={cn(btn, "hover:bg-accent")}>
            <ChevronLeft size={16} />
          </button>
          {pageList(page, pages).map((p, i) =>
            p === "…" ? (
              <span key={`gap-${i}`} className="px-1 text-muted-foreground">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                aria-current={p === page ? "page" : undefined}
                onClick={() => onPage(p)}
                className={cn(btn, p === page ? "bg-primary font-medium text-primary-foreground" : "text-foreground hover:bg-accent")}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" aria-label={tr("Next page")} disabled={page >= pages} onClick={() => onPage(page + 1)} className={cn(btn, "hover:bg-accent")}>
            <ChevronRight size={16} />
          </button>
        </div>
      )}
    </nav>
  );
}
