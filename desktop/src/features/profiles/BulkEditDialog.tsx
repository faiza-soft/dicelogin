"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { Select } from "@/features/dashboard/components/newProfile/fields";
import { listProxies, type SavedProxy } from "@/services/proxy.service";
import { bulkEditProfiles, type BulkEdit } from "@/services/template.service";
import { tr, trn } from "@/i18n/t";

const KEEP = "__keep";

const TIME_ZONES = (() => {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf("timeZone");
  } catch {
    return ["UTC"];
  }
})().map((tz) => ({ value: tz, label: tz.replace(/_/g, " ") }));

const LANGS = ["en-US", "en-GB", "de-DE", "fr-FR", "es-ES", "it-IT", "pt-BR", "nl-NL", "pl-PL", "ru-RU", "tr-TR", "ja-JP", "ko-KR", "zh-CN", "bn-BD", "hi-IN", "ar-SA"];

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid items-start gap-2 py-2.5 sm:grid-cols-[150px_1fr]">
      <span className="pt-2 text-sm font-medium text-foreground">{label}</span>
      <div className="space-y-2">{children}</div>
    </div>
  );
}

/** Profiles → selected → “Edit settings”: change only the fields set here; the rest stays as it is */
export default function BulkEditDialog({ ids, onClose, onDone }: { ids: string[] | null; onClose: () => void; onDone: () => void }) {
  const [proxies, setProxies] = useState<SavedProxy[]>([]);
  const [proxy, setProxy] = useState(KEEP);
  const [timezone, setTimezone] = useState(KEEP);
  const [tzCustom, setTzCustom] = useState("UTC");
  const [location, setLocation] = useState(KEEP);
  const [language, setLanguage] = useState(KEEP);
  const [langCustom, setLangCustom] = useState("en-US");
  const [webrtc, setWebrtc] = useState(KEEP);
  const [clear, setClear] = useState(KEEP);
  const [cloud, setCloud] = useState(KEEP);
  const [protection, setProtection] = useState(KEEP);
  const [tabsMode, setTabsMode] = useState(KEEP);
  const [tabs, setTabs] = useState("");
  const [remarkMode, setRemarkMode] = useState(KEEP);
  const [remark, setRemark] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!ids) return;
    void listProxies()
      .then(setProxies)
      .catch(() => setProxies([]));
  }, [ids]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ids) return;
    const edit: BulkEdit = { ids };
    if (proxy !== KEEP) edit.proxy = proxy === "none" ? { mode: "none" } : { mode: "saved", savedProxyId: proxy };
    const fp: BulkEdit["fingerprint"] = {};
    if (timezone !== KEEP) {
      fp.timezone = timezone;
      fp.timezoneCustom = timezone === "custom" ? tzCustom : null;
    }
    if (location !== KEEP) fp.location = location;
    if (language !== KEEP) {
      fp.language = language;
      fp.customLanguage = language === "custom" ? langCustom : "";
    }
    if (webrtc !== KEEP) fp.webrtc = webrtc;
    if (Object.keys(fp).length) edit.fingerprint = fp;
    if (clear !== KEEP) edit.clearOnClose = clear as BulkEdit["clearOnClose"];
    if (cloud !== KEEP) edit.cloudSync = cloud === "on";
    if (protection !== KEEP) edit.protection = protection === "on";
    if (tabsMode !== KEEP) {
      edit.tabs = {
        mode: tabsMode as "append" | "replace",
        urls: tabs
          .split("\n")
          .map((u) => u.trim())
          .filter(Boolean)
          .map((u) => (/^https?:\/\//i.test(u) ? u : `https://${u}`)),
      };
    }
    if (remarkMode !== KEEP) edit.remark = { mode: remarkMode as "append" | "replace", text: remark };
    if (Object.keys(edit).length === 1) {
      toast(tr("Nothing to change — every field says “Keep”."));
      return;
    }
    setBusy(true);
    try {
      const r = await bulkEditProfiles(edit);
      toast.success(trn(r.updated, "Updated {n} profile", "Updated {n} profiles"));
      onDone();
      onClose();
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not update the profiles."));
    } finally {
      setBusy(false);
    }
  };

  const keep = { value: KEEP, label: tr("Keep as it is") };

  return (
    <Dialog open={!!ids} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{trn(ids?.length ?? 0, "Edit {n} profile", "Edit {n} profiles")}</DialogTitle>
            <DialogDescription>{tr("Only the settings you change here are applied. Everything set to “Keep as it is” stays.")}</DialogDescription>
          </DialogHeader>
          <div className="mt-3 divide-y divide-border">
            <Row label={tr("Proxy")}>
              <Select
                value={proxy}
                onChange={setProxy}
                options={[keep, { value: "none", label: tr("No proxy") }, ...proxies.map((p) => ({ value: p.id, label: `${p.name || p.host} · ${p.type.toUpperCase()} ${p.host}:${p.port}` }))]}
              />
            </Row>
            <Row label={tr("Time zone")}>
              <Select
                value={timezone}
                onChange={setTimezone}
                options={[keep, { value: "proxy", label: tr("Match the proxy") }, { value: "system", label: tr("This computer") }, { value: "custom", label: tr("Choose…") }]}
              />
              {timezone === "custom" && <Select value={tzCustom} onChange={setTzCustom} options={TIME_ZONES} />}
            </Row>
            <Row label={tr("Location")}>
              <Select
                value={location}
                onChange={setLocation}
                options={[keep, { value: "proxy", label: tr("Match the proxy") }, { value: "block", label: tr("Block") }, { value: "system", label: tr("This computer") }]}
              />
            </Row>
            <Row label={tr("Language")}>
              <Select
                value={language}
                onChange={setLanguage}
                options={[keep, { value: "proxy", label: tr("Match the proxy") }, { value: "system", label: tr("This computer") }, { value: "custom", label: tr("Choose…") }]}
              />
              {language === "custom" && <Select value={langCustom} onChange={setLangCustom} options={LANGS.map((l) => ({ value: l, label: l }))} />}
            </Row>
            <Row label="WebRTC">
              <Select
                value={webrtc}
                onChange={setWebrtc}
                options={[keep, { value: "protect", label: tr("Protect my IP") }, { value: "public_only", label: tr("Hide local addresses") }, { value: "default", label: tr("Browser default") }]}
              />
            </Row>
            <Row label={tr("Extra protection")}>
              <Select value={protection} onChange={setProtection} options={[keep, { value: "on", label: tr("On") }, { value: "off", label: tr("Off") }]} />
              {protection === "on" && (
                <p role="note" className="text-xs text-warning">
                  {tr("DiceCore profiles only. Their fingerprint changes the next time they open, which sites you're signed in to may notice. Leave profiles that work well as they are.")}
                </p>
              )}
              {protection === "off" && (
                <p role="note" className="text-xs text-warning">
                  {tr("Their fingerprint changes back to this computer's real values the next time they open.")}
                </p>
              )}
            </Row>
            <Row label={tr("When closed")}>
              <Select
                value={clear}
                onChange={setClear}
                options={[
                  keep,
                  { value: "none", label: tr("Keep everything") },
                  { value: "cache", label: tr("Clear the cache") },
                  { value: "cookies", label: tr("Clear cookies (sign out)") },
                  { value: "all", label: tr("Clear everything") },
                ]}
              />
            </Row>
            <Row label={tr("Cloud sync")}>
              <Select value={cloud} onChange={setCloud} options={[keep, { value: "on", label: tr("On") }, { value: "off", label: tr("Only on this computer") }]} />
            </Row>
            <Row label={tr("Start pages")}>
              <Select value={tabsMode} onChange={setTabsMode} options={[keep, { value: "append", label: tr("Add these pages") }, { value: "replace", label: tr("Replace with these pages") }]} />
              {tabsMode !== KEEP && (
                <textarea
                  rows={3}
                  value={tabs}
                  onChange={(e) => setTabs(e.target.value)}
                  placeholder={tr("One address per line\nexample.com")}
                  className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
                />
              )}
            </Row>
            <Row label={tr("Notes")}>
              <Select value={remarkMode} onChange={setRemarkMode} options={[keep, { value: "append", label: tr("Add a line") }, { value: "replace", label: tr("Replace") }]} />
              {remarkMode !== KEEP && (
                <input
                  value={remark}
                  onChange={(e) => setRemark(e.target.value)}
                  maxLength={500}
                  className="h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40"
                />
              )}
            </Row>
          </div>
          <DialogFooter className="mt-4">
            <button type="button" onClick={onClose} className={btn.secondary}>
              {tr("Cancel")}
            </button>
            <button type="submit" disabled={busy} className={btn.primary}>
              {busy && <Loader2 size={14} className="animate-spin" />} {trn(ids?.length ?? 0, "Apply to {n} profile", "Apply to {n} profiles")}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
