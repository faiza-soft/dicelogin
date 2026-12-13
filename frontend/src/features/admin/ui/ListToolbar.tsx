"use client";

import { useState } from "react";
import { Search } from "lucide-react";

const selectCls = "h-9 rounded-md border border-input bg-card px-2.5 text-sm outline-none focus:border-foreground/40";

/**
 * The row above an admin list: a search box (the search runs on Enter) and any filters.
 * `query` is the search that's running; typing doesn't change it until Enter.
 */
export function ListToolbar({
  query,
  onSearch,
  placeholder,
  children,
}: {
  query?: string;
  onSearch?: (q: string) => void;
  placeholder?: string;
  /** filters (FilterSelect) and buttons */
  children?: React.ReactNode;
}) {
  const [q, setQ] = useState(query ?? "");
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSearch?.(q.trim());
      }}
      className="flex flex-wrap gap-2"
    >
      {onSearch && (
        <div className="flex h-9 min-w-[220px] flex-1 items-center gap-2 rounded-md border border-input bg-card px-2.5">
          <Search size={14} className="text-subtle-foreground" />
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              // clearing the box (✕ or deleting everything) shows the whole list again
              if (!e.target.value && query) onSearch("");
            }}
            placeholder={placeholder ?? "Search (press Enter)"}
            aria-label="Search"
            className="h-full flex-1 bg-transparent text-sm outline-none"
          />
        </div>
      )}
      {children}
    </form>
  );
}

/** A filter of a list: a labelled select */
export function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)} className={selectCls}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
