"use client";

import { useId, useMemo, useState } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { MAX_TAGS, TAG_MAX_LENGTH } from "@/services/group.service";
import { tr } from "@/i18n/t";

/**
 * Tag লেখা: Enter / কমা দিলে chip হয়; Backspace শেষটা মোছে।
 * suggestions — আগে ব্যবহার করা tag (datalist দিয়ে browser-এর নিজের autocomplete)।
 */
export default function TagInput({
  value,
  onChange,
  suggestions = [],
  placeholder = tr("Add a tag and press Enter"),
  ariaLabel = "Tags",
  autoFocus,
}: {
  value: string[];
  onChange: (tags: string[]) => void;
  suggestions?: string[];
  placeholder?: string;
  ariaLabel?: string;
  autoFocus?: boolean;
}) {
  const [draft, setDraft] = useState("");
  const listId = useId();

  const has = (tag: string) => value.some((t) => t.toLowerCase() === tag.toLowerCase());
  const options = useMemo(() => suggestions.filter((s) => !has(s)), [suggestions, value]); // eslint-disable-line react-hooks/exhaustive-deps

  const commit = (raw: string) => {
    const parts = raw
      .split(",")
      .map((t) => t.trim().replace(/\s+/g, " ").slice(0, TAG_MAX_LENGTH))
      .filter(Boolean);
    const next = [...value];
    for (const tag of parts) {
      if (next.length >= MAX_TAGS) break;
      if (!next.some((t) => t.toLowerCase() === tag.toLowerCase())) next.push(tag);
    }
    if (next.length !== value.length) onChange(next);
    setDraft("");
  };

  return (
    <div
      className={cn(
        "flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-card px-2 py-1.5 transition-colors",
        "focus-within:border-foreground/40 focus-within:ring-3 focus-within:ring-foreground/[0.06]",
      )}
    >
      {value.map((tag) => (
        <span key={tag} className="inline-flex h-6 items-center gap-1 rounded-sm bg-muted pl-2 pr-1 text-xs font-medium text-foreground">
          {tag}
          <button
            type="button"
            aria-label={tr("Remove tag {tag}", { tag })}
            onClick={() => onChange(value.filter((t) => t !== tag))}
            className="inline-flex size-4 items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
          >
            <X size={11} />
          </button>
        </span>
      ))}
      <input
        aria-label={ariaLabel}
        list={listId}
        value={draft}
        autoFocus={autoFocus}
        disabled={value.length >= MAX_TAGS}
        maxLength={TAG_MAX_LENGTH + 5}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(",")) commit(v);
          else setDraft(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            if (draft.trim()) commit(draft);
          } else if (e.key === "Backspace" && !draft && value.length) {
            onChange(value.slice(0, -1));
          }
        }}
        onBlur={() => draft.trim() && commit(draft)}
        placeholder={value.length ? "" : value.length >= MAX_TAGS ? tr("Up to {MAX_TAGS} tags", { MAX_TAGS }) : placeholder}
        className="h-6 min-w-24 flex-1 bg-transparent px-1 text-sm text-foreground outline-none placeholder:text-subtle-foreground"
      />
      <datalist id={listId}>
        {options.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
    </div>
  );
}
