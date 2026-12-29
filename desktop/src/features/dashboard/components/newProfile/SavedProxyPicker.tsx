"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { CircleCheck, CircleX, Loader2, Search } from "lucide-react";
import { useProfileStore } from "@/store/createNewProfileStore";
import { listProxies, proxyAddress, type SavedProxy } from "@/services/proxy.service";
import { cn } from "@/lib/utils";
import { inputClass } from "./fields";
import { tr } from "@/i18n/t";

/** New profile → Network: Proxies page-এর saved proxy থেকে একটা বাছা */
export default function SavedProxyPicker() {
  const savedProxyId = useProfileStore((s) => s.savedProxyId);
  const set = useProfileStore((s) => s.set);
  const [items, setItems] = useState<SavedProxy[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [query, setQuery] = useState("");

  useEffect(() => {
    listProxies()
      .then(setItems)
      .catch(() => setFailed(true));
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!items) return [];
    return q
      ? items.filter((p) => `${p.name} ${p.host}:${p.port} ${p.checkIp ?? ""} ${p.checkCountry ?? ""}`.toLowerCase().includes(q))
      : items;
  }, [items, query]);

  const choose = (p: SavedProxy) =>
    // host/port শুধু overview-এ দেখানোর জন্য; backend saved proxy থেকেই আসল মান নেয়
    set({ savedProxyId: p.id, proxyType: p.type, proxyHost: p.host, proxyPort: String(p.port) });

  if (failed) return <p className="pt-2 text-sm text-destructive">{tr("Could not load your proxies.")}</p>;
  if (!items) {
    return (
      <span className="inline-flex items-center gap-2 pt-2 text-sm text-muted-foreground">
        <Loader2 size={14} className="animate-spin" /> {tr("Loading proxies…")}
      </span>
    );
  }
  if (!items.length) {
    return (
      <p className="pt-2 text-sm text-muted-foreground">
        {tr("You have no saved proxies yet.")}{" "}
        <Link href="/dashboard/proxies" className="font-medium text-primary hover:underline">
          {tr("Add them on the Proxies page")}
        </Link>{" "}
        {tr("or choose “New proxy”.")}
      </p>
    );
  }

  const current = items.find((p) => p.id === savedProxyId);

  return (
    <div className="space-y-2">
      {savedProxyId && !current && (
        <p className="text-sm text-destructive">{tr("The proxy this profile used was deleted. Choose another one.")}</p>
      )}
      {items.length > 6 && (
        <div className="relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle-foreground" />
          <input
            aria-label={tr("Search saved proxies")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tr("Search name, host, country…")}
            className={cn(inputClass, "pl-9")}
          />
        </div>
      )}
      <div role="radiogroup" aria-label={tr("Saved proxies")} className="custom-scrollbar max-h-64 overflow-y-auto rounded-md border border-border">
        {filtered.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">{tr("No proxies match your search.")}</p>
        ) : (
          filtered.map((p) => {
            const active = p.id === savedProxyId;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => choose(p)}
                className={cn(
                  "flex w-full items-center gap-3 border-b border-border px-3 py-2.5 text-left text-sm last:border-0",
                  active ? "bg-primary-soft" : "hover:bg-accent/60",
                )}
              >
                <span
                  className={cn(
                    "flex size-4 shrink-0 items-center justify-center rounded-full border",
                    active ? "border-primary" : "border-input",
                  )}
                >
                  {active && <span className="size-2 rounded-full bg-primary" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium text-foreground">{p.name || proxyAddress(p)}</span>
                  <span className="block truncate font-mono text-xs text-muted-foreground">
                    {p.type.toUpperCase()}
                    {p.name ? ` · ${proxyAddress(p)}` : p.username ? ` · ${p.username}` : ""}
                  </span>
                </span>
                {p.checkStatus === "ok" ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <CircleCheck size={13} className="text-success" />
                    {p.checkCountry?.toUpperCase() ?? "OK"}
                  </span>
                ) : p.checkStatus === "failed" ? (
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                    <CircleX size={13} className="text-destructive" /> {tr("Not working")}
                  </span>
                ) : null}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
}
