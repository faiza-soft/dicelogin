"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Check, CircleCheck, Loader2, TriangleAlert } from "lucide-react";
import api from "@/lib/api";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import EngineIcon from "@/components/brand/EngineIcon";
import { Segmented, TextInput } from "@/features/dashboard/components/newProfile/fields";
import { groupDot, type ProfileGroup } from "@/services/group.service";
import { cn } from "@/lib/utils";
import { parseStoreInput } from "./storeUrl";
import { tr } from "@/i18n/t";

export type TeamExtension = {
  id: string;
  engine: "chromium" | "firefox";
  storeId: string;
  name: string;
  version: string;
  enabled: boolean;
  allGroups: boolean;
  addedBy: string;
  groups: { id: string; name: string; color: string }[];
};

/** নতুন extension (extension = null) বা কোন group-এ চলবে বদলানো */
export default function ExtensionDialog({
  open,
  extension,
  groups,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  extension: TeamExtension | null;
  groups: ProfileGroup[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const [engine, setEngine] = useState<"chromium" | "firefox">("chromium");
  const [input, setInput] = useState("");
  const [found, setFound] = useState<{ storeId: string; name: string; version: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [checkError, setCheckError] = useState<string | null>(null);
  const [allGroups, setAllGroups] = useState(true);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEngine(extension?.engine ?? "chromium");
    setInput("");
    setFound(extension ? { storeId: extension.storeId, name: extension.name, version: extension.version } : null);
    setCheckError(null);
    setAllGroups(extension?.allGroups ?? true);
    setGroupIds(extension?.groups.map((g) => g.id) ?? []);
  }, [open, extension]);

  const ref = parseStoreInput(input, engine);
  const desktop = typeof window !== "undefined" ? window.dicelogin?.browser : undefined;

  // Store link-ই browser ঠিক করে দেয়
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (ref && ref.engine !== engine) setEngine(ref.engine);
  }, [ref, engine]);

  const check = async () => {
    if (!ref || !desktop) return;
    setChecking(true);
    setCheckError(null);
    setFound(null);
    try {
      const r = await desktop.inspectExtension(ref.engine, ref.storeId);
      if (!r.ok) throw new Error(r.error);
      setFound({ storeId: ref.storeId, name: r.data.name, version: r.data.version });
    } catch (err) {
      setCheckError((err as Error).message || tr("Couldn't download it from the store."));
    } finally {
      setChecking(false);
    }
  };

  const save = async () => {
    if (!found) return;
    setSaving(true);
    try {
      const where = { allGroups, groupIds: allGroups ? [] : groupIds };
      if (extension) await api.patch(`/extensions/${extension.id}`, where);
      else await api.post("/extensions", { engine, storeId: found.storeId, name: found.name, version: found.version, ...where });
      toast.success(extension ? tr("Extension updated") : tr("{name} added — it's installed the next time a profile opens", { name: found.name }));
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not save."));
    } finally {
      setSaving(false);
    }
  };

  const toggle = (id: string) => setGroupIds((g) => (g.includes(id) ? g.filter((x) => x !== id) : [...g, id]));

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{extension ? tr("Where {name} is installed", { name: extension.name }) : tr("Add an extension")}</DialogTitle>
          <DialogDescription>
            {extension
              ? tr("Profiles in these groups get it the next time they open.")
              : tr("Paste a link from the Chrome Web Store or Firefox Add-ons. DiceLogin downloads it from the store.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {!extension && (
            <>
              <div className="space-y-1.5">
                <p className="text-sm font-medium text-foreground">{tr("Browser")}</p>
                <Segmented<"chromium" | "firefox">
                  ariaLabel={tr("Browser")}
                  value={engine}
                  onChange={(v) => {
                    setEngine(v);
                    setFound(null);
                  }}
                  options={[
                    { value: "chromium", label: "DiceCore", icon: <EngineIcon engine="chromium" size={14} /> },
                    { value: "firefox", label: "DiceFox", icon: <EngineIcon engine="firefox" size={14} /> },
                  ]}
                />
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ext-link" className="text-sm font-medium text-foreground">
                  {tr("Store link or id")}
                </label>
                <div className="flex gap-2">
                  <TextInput
                    id="ext-link"
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      setFound(null);
                      setCheckError(null);
                    }}
                    onKeyDown={(e) => e.key === "Enter" && ref && void check()}
                    placeholder={engine === "chromium" ? tr("https://chromewebstore.google.com/detail/…") : tr("https://addons.mozilla.org/…/addon/…")}
                    spellCheck={false}
                    autoFocus
                  />
                  <button onClick={check} disabled={!ref || checking || !desktop} className={btn.secondary}>
                    {checking && <Loader2 size={14} className="animate-spin" />} {tr("Check")}
                  </button>
                </div>
                {input.trim() && !ref && (
                  <p className="text-xs text-warning">
                    {engine === "chromium" ? tr("Use a Chrome Web Store link or a 32-letter id.") : tr("Use an addons.mozilla.org link or the add-on's name in its link.")}
                  </p>
                )}
                {!desktop && <p className="text-xs text-muted-foreground">{tr("Adding extensions works in the desktop app.")}</p>}
              </div>
              {checkError && (
                <p className="flex items-start gap-2 text-sm text-foreground">
                  <TriangleAlert size={15} className="mt-0.5 shrink-0 text-warning" /> {checkError}
                </p>
              )}
              {found && (
                <div className="flex items-center gap-3 rounded-md border border-success/30 bg-success/10 p-3 text-sm">
                  <CircleCheck size={16} className="text-success" />
                  <span className="text-foreground">
                    <span className="font-medium">{found.name}</span> <span className="text-muted-foreground">{found.version}</span>
                  </span>
                </div>
              )}
            </>
          )}

          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">{tr("Install in")}</p>
            <Segmented<"all" | "some">
              ariaLabel={tr("Install in")}
              value={allGroups ? "all" : "some"}
              onChange={(v) => setAllGroups(v === "all")}
              options={[
                { value: "all", label: tr("Every profile") },
                { value: "some", label: tr("Chosen groups") },
              ]}
            />
            {!allGroups &&
              (groups.length === 0 ? (
                <p className="text-sm text-muted-foreground">{tr("You have no groups yet.")}</p>
              ) : (
                <div className="custom-scrollbar max-h-44 overflow-y-auto rounded-md border border-border">
                  {groups.map((g) => {
                    const on = groupIds.includes(g.id);
                    return (
                      <button
                        key={g.id}
                        type="button"
                        role="checkbox"
                        aria-checked={on}
                        onClick={() => toggle(g.id)}
                        className="flex w-full items-center gap-3 border-b border-border px-3 py-2 text-left text-sm last:border-0 hover:bg-accent/60"
                      >
                        <span className={cn("flex size-4 items-center justify-center rounded-sm border", on ? "border-primary bg-primary text-primary-foreground" : "border-input")}>
                          {on && <Check size={11} />}
                        </span>
                        <span className={cn("size-2 rounded-full", groupDot(g.color))} />
                        <span className="flex-1 text-foreground">{g.name}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
          </div>
        </div>

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)} disabled={saving}>
            {tr("Cancel")}
          </button>
          <button
            type="button"
            className={btn.primary}
            onClick={save}
            disabled={saving || !found || (!allGroups && groupIds.length === 0)}
          >
            {saving && <Loader2 size={15} className="animate-spin" />}
            {extension ? tr("Save") : tr("Add extension")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
