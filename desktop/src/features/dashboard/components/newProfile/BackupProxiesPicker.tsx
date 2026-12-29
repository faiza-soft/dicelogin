"use client";

import { useEffect, useState } from "react";
import { ArrowDown, ArrowUp, Loader2, Plus, X } from "lucide-react";
import { useProfileStore } from "@/store/createNewProfileStore";
import { listProxies, proxyAddress, type SavedProxy } from "@/services/proxy.service";
import { inputClass } from "./fields";
import { tr } from "@/i18n/t";

const MAX_BACKUPS = 5;

/** Network → backup proxies: tried in order when the profile's own proxy doesn't answer */
export default function BackupProxiesPicker() {
  const ids = useProfileStore((s) => s.backupProxyIds);
  const mainId = useProfileStore((s) => (s.proxyMode === "saved" ? s.savedProxyId : null));
  const set = useProfileStore((s) => s.set);
  const [items, setItems] = useState<SavedProxy[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    listProxies()
      .then(setItems)
      .catch(() => setFailed(true));
  }, []);

  if (failed) return <p className="pt-2 text-sm text-destructive">{tr("Could not load your proxies.")}</p>;
  if (!items) {
    return (
      <span className="inline-flex items-center gap-2 pt-2 text-sm text-muted-foreground">
        <Loader2 size={14} className="animate-spin" /> {tr("Loading proxies…")}
      </span>
    );
  }

  const byId = new Map(items.map((p) => [p.id, p]));
  const chosen = ids.filter((id) => byId.has(id));
  const free = items.filter((p) => p.id !== mainId && !chosen.includes(p.id));

  const move = (i: number, d: -1 | 1) => {
    const next = [...chosen];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    set({ backupProxyIds: next });
  };

  return (
    <div className="space-y-2">
      {chosen.length === 0 && <p className="pt-1 text-sm text-muted-foreground">{tr("No backups. If the proxy is down, the profile won’t open.")}</p>}
      {chosen.map((id, i) => {
        const p = byId.get(id)!;
        return (
          <div key={id} className="flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm">
            <span className="w-5 text-xs text-subtle-foreground">{i + 1}.</span>
            <span className="min-w-0 flex-1 truncate">
              <span className="font-medium text-foreground">{p.name || proxyAddress(p)}</span>
              {p.name && <span className="ml-2 font-mono text-xs text-muted-foreground">{proxyAddress(p)}</span>}
            </span>
            <button type="button" aria-label={tr("Move up")} disabled={i === 0} onClick={() => move(i, -1)} className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30">
              <ArrowUp size={14} />
            </button>
            <button
              type="button"
              aria-label={tr("Move down")}
              disabled={i === chosen.length - 1}
              onClick={() => move(i, 1)}
              className="rounded p-1 text-muted-foreground hover:bg-accent disabled:opacity-30"
            >
              <ArrowDown size={14} />
            </button>
            <button
              type="button"
              aria-label={tr("Remove backup")}
              onClick={() => set({ backupProxyIds: chosen.filter((x) => x !== id) })}
              className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
            >
              <X size={14} />
            </button>
          </div>
        );
      })}
      {chosen.length < MAX_BACKUPS && free.length > 0 && (
        <div className="flex items-center gap-2">
          <Plus size={14} className="text-subtle-foreground" />
          <select
            aria-label={tr("Add a backup proxy")}
            value=""
            onChange={(e) => e.target.value && set({ backupProxyIds: [...chosen, e.target.value] })}
            className={inputClass}
          >
            <option value="">{tr("Add a backup proxy…")}</option>
            {free.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name ? `${p.name} — ${proxyAddress(p)}` : proxyAddress(p)}
              </option>
            ))}
          </select>
        </div>
      )}
      {items.length === 0 && <p className="text-xs text-muted-foreground">{tr("Save proxies on the Proxies page to use them as backups.")}</p>}
    </div>
  );
}
