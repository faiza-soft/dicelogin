"use client";

import { useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2, Search } from "lucide-react";
import api from "@/lib/api";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import EngineIcon from "@/components/brand/EngineIcon";
import { inputClass } from "@/features/dashboard/components/newProfile/fields";
import { assignProxy, proxyLabel, type SavedProxy } from "@/services/proxy.service";
import { useRunStore } from "@/store/runStore";
import { cn } from "@/lib/utils";
import { tr, trn } from "@/i18n/t";

type ProfileRow = {
  id: string;
  name: string;
  browserType: string;
  proxy: { host: string | null; port: number | null; savedProxyId?: string | null } | null;
};

/** একটা saved proxy অনেকগুলো profile-এ বসানো */
export default function AssignProxyDialog({
  proxy,
  onOpenChange,
  onAssigned,
}: {
  proxy: SavedProxy | null;
  onOpenChange: (open: boolean) => void;
  onAssigned: () => void;
}) {
  const [profiles, setProfiles] = useState<ProfileRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const runs = useRunStore((s) => s.run);

  useEffect(() => {
    if (!proxy) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setQuery("");
    setSelected(new Set());
    setLoading(true);
    api
      .get("/profiles")
      .then(({ data }) => setProfiles(data.profiles ?? []))
      .catch(() => toast.error(tr("Could not load profiles.")))
      .finally(() => setLoading(false));
  }, [proxy]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? profiles.filter((p) => `${p.name} ${p.id} ${p.proxy?.host ?? ""}`.toLowerCase().includes(q)) : profiles;
  }, [profiles, query]);

  const isRunning = (id: string) => {
    const r = runs[id];
    return r === "running" || r === "starting" || r === "stopping";
  };

  const toggle = (id: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const selectable = filtered.filter((p) => !isRunning(p.id));
  const allSelected = selectable.length > 0 && selectable.every((p) => selected.has(p.id));

  const submit = async () => {
    if (!proxy || !selected.size) return;
    setSaving(true);
    try {
      const { assigned } = await assignProxy(proxy.id, [...selected]);
      toast.success(assigned === 1 ? tr("Proxy added to 1 profile") : tr("Proxy added to {assigned} profiles", { assigned }));
      onAssigned();
      onOpenChange(false);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not assign the proxy."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={proxy !== null} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr("Use “")}{proxy ? proxyLabel(proxy) : ""}{tr("” in profiles")}</DialogTitle>
          <DialogDescription>
            {tr("The selected profiles switch to this proxy. Their current proxy is replaced.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle-foreground" />
            <input
              aria-label={tr("Search profiles")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tr("Search profiles")}
              className={cn(inputClass, "pl-9")}
            />
          </div>

          <div className="overflow-hidden rounded-md border border-border">
            {loading ? (
              <div className="flex justify-center py-10 text-muted-foreground">
                <Loader2 size={18} className="animate-spin" />
              </div>
            ) : filtered.length === 0 ? (
              <p className="py-10 text-center text-sm text-muted-foreground">
                {profiles.length ? tr("No profiles match your search.") : tr("You have no profiles yet.")}
              </p>
            ) : (
              <>
                <label className="flex cursor-pointer items-center gap-3 border-b border-border bg-muted/60 px-3 py-2 text-xs font-medium text-muted-foreground">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={() =>
                      setSelected(allSelected ? new Set() : new Set(selectable.map((p) => p.id)))
                    }
                    className="size-4 rounded-sm accent-primary"
                  />
                  {tr("Select all")}{query ? tr(" shown") : ""}
                </label>
                <ul className="custom-scrollbar max-h-72 overflow-y-auto">
                  {filtered.map((p) => {
                    const running = isRunning(p.id);
                    const current = p.proxy?.savedProxyId === proxy?.id;
                    return (
                      <li key={p.id} className="border-b border-border last:border-0">
                        <label
                          className={cn(
                            "flex items-center gap-3 px-3 py-2.5 text-sm",
                            running ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-accent/60",
                          )}
                        >
                          <input
                            type="checkbox"
                            disabled={running}
                            checked={selected.has(p.id)}
                            onChange={() => toggle(p.id)}
                            className="size-4 rounded-sm accent-primary"
                          />
                          <EngineIcon engine={p.browserType} size={16} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-medium text-foreground">{p.name || tr("Untitled profile")}</span>
                            <span className="block truncate font-mono text-xs text-subtle-foreground">
                              {current
                                ? tr("Uses this proxy")
                                : p.proxy?.host
                                  ? `${p.proxy.host}:${p.proxy.port}`
                                  : tr("Direct connection")}
                            </span>
                          </span>
                          {running && <span className="text-xs text-muted-foreground">{tr("Running — close first")}</span>}
                        </label>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}
          </div>
        </div>

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)} disabled={saving}>
            {tr("Cancel")}
          </button>
          <button type="button" className={btn.primary} onClick={submit} disabled={saving || !selected.size}>
            {saving && <Loader2 size={15} className="animate-spin" />}
            {selected.size ? trn(selected.size, "Use in {n} profile", "Use in {n} profiles") : tr("Use in profiles")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
