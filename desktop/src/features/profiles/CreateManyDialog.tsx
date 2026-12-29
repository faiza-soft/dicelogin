"use client";

import { useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { Select } from "@/features/dashboard/components/newProfile/fields";
import { listProxies, type SavedProxy } from "@/services/proxy.service";
import { bulkCreateProfiles, deleteTemplate, listTemplates, type ProfileTemplate } from "@/services/template.service";
import { buildPayload, defaultFormState } from "@/store/createNewProfileStore";
import type { ProfileGroup } from "@/services/group.service";
import { tr, trn } from "@/i18n/t";

const DEFAULT = "__default";
const KEEP_GROUP = "__template";

const fieldCls = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

const preview = (pattern: string, n: number, width: number) => {
  const num = String(n).padStart(width, "0");
  const base = pattern.trim() || "Profile {n}";
  return /\{n\}/i.test(base) ? base.replace(/\{n\}/gi, num) : `${base} ${num}`;
};

/** Profiles → “Create many”: N profiles from a template, one proxy each */
export default function CreateManyDialog({
  open,
  groups,
  onClose,
  onDone,
}: {
  open: boolean;
  groups: ProfileGroup[];
  onClose: () => void;
  onDone: () => void;
}) {
  const [templates, setTemplates] = useState<ProfileTemplate[]>([]);
  const [proxies, setProxies] = useState<SavedProxy[]>([]);
  const [templateId, setTemplateId] = useState(DEFAULT);
  const [count, setCount] = useState(10);
  const [pattern, setPattern] = useState("Profile {n}");
  const [group, setGroup] = useState(KEEP_GROUP);
  const [proxyMode, setProxyMode] = useState<"none" | "base" | "saved" | "list">("none");
  const [pickedProxies, setPickedProxies] = useState<Set<string>>(new Set());
  const [list, setList] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open) return;
    void Promise.all([listTemplates().catch(() => []), listProxies().catch(() => [])]).then(([t, p]) => {
      setTemplates(t);
      setProxies(p);
    });
  }, [open]);

  const listCount = useMemo(() => list.split("\n").filter((l) => l.trim() && !l.trim().startsWith("#")).length, [list]);
  const width = String(count).length;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      const r = await bulkCreateProfiles({
        ...(templateId === DEFAULT ? { settings: buildPayload(defaultFormState()) } : { templateId }),
        count,
        namePattern: pattern,
        ...(group === KEEP_GROUP ? {} : { groupId: group === "none" ? null : group }),
        proxies:
          proxyMode === "saved"
            ? { mode: "saved", savedProxyIds: [...pickedProxies] }
            : proxyMode === "list"
              ? { mode: "list", list }
              : { mode: proxyMode },
      });
      if (r.failed.length) toast.error(tr("{count} not created: {reason}", { count: r.failed.length, reason: r.failed[0].reason }), { duration: 8000 });
      if (r.created.length) toast.success(tr("Created {count} profiles", { count: r.created.length }));
      onDone();
      if (!r.failed.length) onClose();
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not create the profiles."));
    } finally {
      setBusy(false);
    }
  };

  const removeTemplate = async (t: ProfileTemplate) => {
    try {
      await deleteTemplate(t.id);
      setTemplates((l) => l.filter((x) => x.id !== t.id));
      if (templateId === t.id) setTemplateId(DEFAULT);
      toast.success(tr("Template “{name}” deleted", { name: t.name }));
    } catch {
      toast.error(tr("Could not delete the template."));
    }
  };

  const canSubmit =
    count >= 1 && (proxyMode !== "saved" || pickedProxies.size > 0) && (proxyMode !== "list" || listCount > 0) && !busy;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-xl">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{tr("Create many profiles")}</DialogTitle>
            <DialogDescription>{tr("Same settings for all of them, a numbered name each, and a different proxy for each if you like.")}</DialogDescription>
          </DialogHeader>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">{tr("Start from")}</span>
            <Select
              value={templateId}
              onChange={setTemplateId}
              options={[{ value: DEFAULT, label: tr("Default settings (DiceCore, Windows)") }, ...templates.map((t) => ({ value: t.id, label: tr("Template: {name}", { name: t.name }) }))]}
            />
            {templateId !== DEFAULT && (
              <button
                type="button"
                onClick={() => {
                  const t = templates.find((x) => x.id === templateId);
                  if (t) void removeTemplate(t);
                }}
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-destructive"
              >
                <Trash2 size={12} /> {tr("Delete this template")}
              </button>
            )}
          </label>

          <div className="grid gap-3 sm:grid-cols-[120px_1fr]">
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">{tr("How many")}</span>
              <input type="number" min={1} max={500} value={count} onChange={(e) => setCount(Math.min(500, Math.max(1, Number(e.target.value) || 1)))} className={fieldCls} />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">{tr("Names")}</span>
              <input value={pattern} onChange={(e) => setPattern(e.target.value)} maxLength={100} className={fieldCls} />
              <span className="block text-xs text-muted-foreground">
                {tr("{n} is the number: {preview}, {preview2} … {preview3}", { preview: preview(pattern, 1, width), preview2: preview(pattern, 2, width), preview3: preview(pattern, count, width) })}
              </span>
            </label>
          </div>

          <label className="block space-y-1.5">
            <span className="text-sm font-medium text-foreground">{tr("Group")}</span>
            <Select
              value={group}
              onChange={setGroup}
              options={[{ value: KEEP_GROUP, label: tr("As in the template") }, { value: "none", label: tr("No group") }, ...groups.map((g) => ({ value: g.id, label: g.name }))]}
            />
          </label>

          <fieldset className="space-y-2">
            <legend className="text-sm font-medium text-foreground">{tr("Proxies")}</legend>
            <Select
              value={proxyMode}
              onChange={(v) => setProxyMode(v as typeof proxyMode)}
              options={[
                { value: "none", label: tr("No proxy") },
                { value: "base", label: tr("As in the template") },
                { value: "saved", label: tr("From my proxy list — one each, in turn") },
                { value: "list", label: tr("Paste a list — one each, in turn") },
              ]}
            />
            {proxyMode === "saved" && (
              <div className="custom-scrollbar max-h-44 space-y-0.5 overflow-y-auto rounded-md border border-border p-2">
                {proxies.length === 0 ? (
                  <p className="text-xs text-muted-foreground">{tr("No saved proxies yet — add them on the Proxies page.")}</p>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => setPickedProxies(pickedProxies.size === proxies.length ? new Set() : new Set(proxies.map((p) => p.id)))}
                      className="mb-1 text-xs font-medium text-primary hover:underline"
                    >
                      {pickedProxies.size === proxies.length ? tr("Clear all") : tr("Select all")}
                    </button>
                    {proxies.map((p) => (
                      <label key={p.id} className="flex items-center gap-2 rounded px-1.5 py-1 text-xs hover:bg-accent">
                        <input
                          type="checkbox"
                          checked={pickedProxies.has(p.id)}
                          onChange={() =>
                            setPickedProxies((s) => {
                              const n = new Set(s);
                              if (n.has(p.id)) n.delete(p.id);
                              else n.add(p.id);
                              return n;
                            })
                          }
                          className="accent-primary"
                        />
                        <span className="truncate font-mono">
                          {p.name ? `${p.name} · ` : ""}
                          {p.type.toUpperCase()} {p.host}:{p.port}
                        </span>
                      </label>
                    ))}
                  </>
                )}
              </div>
            )}
            {proxyMode === "list" && (
              <>
                <textarea
                  rows={5}
                  value={list}
                  onChange={(e) => setList(e.target.value)}
                  placeholder={tr("host:port:user:pass\nsocks5://user:pass@host:port")}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 font-mono text-xs outline-none focus:border-foreground/40"
                />
                <span className="text-xs text-muted-foreground">
                  {trn(listCount, "{n} proxy", "{n} proxies")}
                  {listCount > 0 && listCount < count && tr(" — they repeat after {listCount} profiles", { listCount })}
                </span>
              </>
            )}
            {proxyMode === "saved" && pickedProxies.size > 1 && pickedProxies.size < count && (
              <span className="text-xs text-muted-foreground">{tr("{n} proxies — they repeat after {n} profiles", { n: pickedProxies.size })}</span>
            )}
          </fieldset>

          <DialogFooter>
            <button type="button" onClick={onClose} className={btn.secondary}>
              {tr("Cancel")}
            </button>
            <button type="submit" disabled={!canSubmit} className={btn.primary}>
              {busy && <Loader2 size={14} className="animate-spin" />} {tr("Create {count} profiles", { count })}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
