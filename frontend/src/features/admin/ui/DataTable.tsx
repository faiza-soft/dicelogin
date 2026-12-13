"use client";

import type { LucideIcon } from "lucide-react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import EmptyState from "@/components/common/EmptyState";
import { Loading } from "@/components/common/Panel";
import Pagination, { type PaginationProps } from "@/components/common/Pagination";
import { cn } from "@/lib/utils";

export type Column<T> = {
  /** unique per table */
  key: string;
  header: React.ReactNode;
  cell: (row: T) => React.ReactNode;
  /** the field the API sorts by; the header becomes a sort button */
  sort?: string;
  align?: "right";
  /** extra classes for the cells (e.g. "w-32", "text-muted-foreground") */
  className?: string;
  /**
   * On a phone each row is a card: "title" is its heading (one column), "hide" leaves the column out,
   * and the rest (the default) are listed under the heading as label · value.
   */
  mobile?: "title" | "hide";
};

export type Selection<T> = {
  selected: Set<string>;
  onChange: (next: Set<string>) => void;
  /** rows this staff member may act on; the others can't be ticked */
  canSelect?: (row: T) => boolean;
  /** "Select every account on this page" */
  label: string;
  rowLabel: (row: T) => string;
};

/**
 * Every admin list: a table on a computer (sort buttons, ticks, a ⋯ menu that stays in view on the right) and
 * one card per row on a phone, with loading, empty and paging in one place.
 */
export default function DataTable<T>({
  rows,
  rowKey,
  columns,
  loading,
  empty,
  sort,
  onSort,
  selection,
  actions,
  pager,
  minWidth = 720,
  rowClassName,
}: {
  rows: T[];
  rowKey: (row: T) => string;
  columns: Column<T>[];
  loading?: boolean;
  empty: { icon: LucideIcon; title: string; description?: string };
  sort?: string;
  onSort?: (sort: string) => void;
  selection?: Selection<T>;
  /** the ⋯ menu (or buttons) of a row */
  actions?: (row: T) => React.ReactNode;
  pager?: PaginationProps;
  /** the table scrolls sideways below this width (computer view) */
  minWidth?: number;
  rowClassName?: (row: T) => string | undefined;
}) {
  const selectable = selection ? rows.filter((r) => selection.canSelect?.(r) ?? true) : [];
  const allChosen = !!selection && selectable.length > 0 && selectable.every((r) => selection.selected.has(rowKey(r)));
  const someChosen = !!selection && rows.some((r) => selection.selected.has(rowKey(r)));
  const toggle = (id: string) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    selection.onChange(next);
  };
  const tick = (r: T) => {
    if (!selection) return null;
    const id = rowKey(r);
    const can = selection.canSelect?.(r) ?? true;
    return (
      <input
        type="checkbox"
        aria-label={`Select ${selection.rowLabel(r)}`}
        checked={selection.selected.has(id)}
        disabled={!can}
        title={can ? undefined : "You can't change this one"}
        onChange={() => toggle(id)}
        className="size-4 accent-[var(--primary)] disabled:opacity-40"
      />
    );
  };
  const title = columns.find((c) => c.mobile === "title") ?? columns[0];
  const details = columns.filter((c) => c !== title && c.mobile !== "hide");

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      {loading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState icon={empty.icon} title={empty.title} description={empty.description} />
      ) : (
        <>
          {/* computer: a table */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm" style={{ minWidth }}>
              <thead className="bg-muted text-xs text-muted-foreground">
                <tr>
                  {selection && (
                    <th className="w-10 px-4 py-2.5">
                      <input
                        type="checkbox"
                        aria-label={selection.label}
                        checked={allChosen}
                        ref={(el) => {
                          if (el) el.indeterminate = someChosen && !allChosen;
                        }}
                        onChange={() => selection.onChange(allChosen ? new Set() : new Set(selectable.map(rowKey)))}
                        disabled={selectable.length === 0}
                        className="size-4 accent-[var(--primary)]"
                      />
                    </th>
                  )}
                  {columns.map((c) =>
                    c.sort && onSort ? (
                      <SortHeader key={c.key} label={c.header} field={c.sort} sort={sort ?? ""} onSort={onSort} right={c.align === "right"} />
                    ) : (
                      <th key={c.key} className={cn("px-4 py-2.5 font-medium", c.align === "right" && "text-right")}>
                        {c.header}
                      </th>
                    ),
                  )}
                  {actions && <th className="sticky right-0 bg-muted px-4 py-2.5 text-right font-medium">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const id = rowKey(r);
                  return (
                    <tr key={id} className={cn("group border-t border-border hover:bg-accent/50", selection?.selected.has(id) && "bg-primary-soft/40", rowClassName?.(r))}>
                      {selection && <td className="px-4 py-3">{tick(r)}</td>}
                      {columns.map((c) => (
                        <td key={c.key} className={cn("px-4 py-3", c.align === "right" && "text-right tabular-nums", c.className)}>
                          {c.cell(r)}
                        </td>
                      ))}
                      {actions && <td className="sticky right-0 bg-card px-4 py-2 text-right group-hover:bg-accent">{actions(r)}</td>}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* phone: a card per row */}
          <ul className="divide-y divide-border md:hidden">
            {rows.map((r) => {
              const id = rowKey(r);
              return (
                <li key={id} className={cn("px-4 py-3", selection?.selected.has(id) && "bg-primary-soft/40", rowClassName?.(r))}>
                  <div className="flex items-start gap-3">
                    {selection && <div className="pt-0.5">{tick(r)}</div>}
                    <div className="min-w-0 flex-1 text-sm">{title.cell(r)}</div>
                    {actions && <div className="-mr-1 -mt-1 shrink-0">{actions(r)}</div>}
                  </div>
                  {details.length > 0 && (
                    <dl className={cn("mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm", selection && "pl-7")}>
                      {details.map((c) => (
                        <div key={c.key} className="contents">
                          <dt className="text-xs leading-5 text-muted-foreground">{c.header}</dt>
                          <dd className="min-w-0 text-foreground">{c.cell(r)}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
      {pager && <Pagination {...pager} />}
    </div>
  );
}

/** A column title that sorts the list: first click A→Z / smallest first, second click the other way */
function SortHeader({ label, field, sort, onSort, right }: { label: React.ReactNode; field: string; sort: string; onSort: (s: string) => void; right?: boolean }) {
  const active = sort.replace(/^-/, "") === field;
  const desc = sort.startsWith("-");
  const Icon = !active ? ArrowUpDown : desc ? ArrowDown : ArrowUp;
  return (
    <th className={cn("px-4 py-2.5 font-medium", right && "text-right")} aria-sort={active ? (desc ? "descending" : "ascending") : "none"}>
      <button onClick={() => onSort(active && !desc ? `-${field}` : field)} className={cn("inline-flex items-center gap-1 hover:text-foreground", active && "text-foreground")}>
        {label} <Icon size={12} />
      </button>
    </th>
  );
}
