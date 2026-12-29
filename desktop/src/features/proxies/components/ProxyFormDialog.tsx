"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { ClipboardPaste, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { Segmented, TextInput } from "@/features/dashboard/components/newProfile/fields";
import { parseProxy, splitProxyLine } from "@/store/createNewProfileStore";
import {
  createProxy,
  getProxy,
  updateProxy,
  type ProxyProtocol,
  type SavedProxy,
} from "@/services/proxy.service";
import { tr } from "@/i18n/t";

type Form = {
  name: string;
  type: ProxyProtocol;
  host: string;
  port: string;
  username: string;
  password: string;
  changeIpUrl: string;
  remark: string;
};

const EMPTY: Form = { name: "", type: "http", host: "", port: "", username: "", password: "", changeIpUrl: "", remark: "" };

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <p className="text-sm font-medium text-foreground">{label}</p>
      {children}
      {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** Proxy যোগ / বদলানো। editId দিলে edit mode। */
export default function ProxyFormDialog({
  open,
  editId,
  onOpenChange,
  onSaved,
}: {
  open: boolean;
  editId: string | null;
  onOpenChange: (open: boolean) => void;
  onSaved: (proxy: SavedProxy) => void;
}) {
  const [form, setForm] = useState<Form>(EMPTY);
  const [paste, setPaste] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPaste("");
    if (!editId) {
      setForm(EMPTY);
      return;
    }
    setLoading(true);
    getProxy(editId)
      .then((p) =>
        setForm({
          name: p.name,
          type: p.type,
          host: p.host,
          port: String(p.port),
          username: p.username ?? "",
          password: p.password ?? "",
          changeIpUrl: p.changeIpUrl ?? "",
          remark: p.remark,
        }),
      )
      .catch(() => {
        toast.error(tr("Could not load this proxy."));
        onOpenChange(false);
      })
      .finally(() => setLoading(false));
  }, [open, editId, onOpenChange]);

  const set = (patch: Partial<Form>) => setForm((f) => ({ ...f, ...patch }));

  const applyPaste = (value: string) => {
    setPaste(value);
    const parsed = parseProxy(value);
    if (!parsed) return;
    set({ host: parsed.host, port: parsed.port, username: parsed.user, password: parsed.pass, ...(parsed.type ? { type: parsed.type } : {}) });
  };

  const valid = form.host.trim() && /^\d+$/.test(form.port) && Number(form.port) <= 65535 && Number(form.port) > 0;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    const input = {
      name: form.name.trim(),
      type: form.type,
      host: form.host.trim(),
      port: Number(form.port),
      username: form.username || null,
      password: form.password || null,
      changeIpUrl: form.changeIpUrl.trim() || null,
      remark: form.remark.trim(),
    };
    try {
      const saved = editId ? await updateProxy(editId, input) : await createProxy(input);
      toast.success(editId ? tr("Proxy updated") : tr("Proxy added"));
      onSaved(saved);
      onOpenChange(false);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not save the proxy."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{editId ? tr("Edit proxy") : tr("Add proxy")}</DialogTitle>
          <DialogDescription>
            {editId
              ? tr("Profiles that use this proxy get the new details too.")
              : tr("Save a proxy once and use it in any profile.")}
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center py-10 text-muted-foreground">
            <Loader2 size={18} className="animate-spin" />
          </div>
        ) : (
          <form id="proxy-form" onSubmit={save} className="space-y-4">
            {!editId && (
              <div className="relative">
                <ClipboardPaste
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle-foreground"
                />
                <TextInput
                  aria-label={tr("Paste a proxy line")}
                  value={paste}
                  onChange={(e) => applyPaste(e.target.value)}
                  placeholder={tr("Paste: socks5://user:pass@host:port  or  host:port:user:pass")}
                  className="pl-9 font-mono text-xs"
                  spellCheck={false}
                />
              </div>
            )}

            <Field label={tr("Name")} hint={tr("Optional — helps you tell proxies apart.")}>
              <TextInput value={form.name} onChange={(e) => set({ name: e.target.value })} placeholder={tr("e.g. US residential 1")} maxLength={100} />
            </Field>

            <Field label={tr("Protocol")}>
              <Segmented<ProxyProtocol>
                ariaLabel={tr("Proxy protocol")}
                value={form.type}
                onChange={(v) => set({ type: v })}
                options={[
                  { value: "http", label: "HTTP" },
                  { value: "https", label: "HTTPS" },
                  { value: "socks5", label: "SOCKS5" },
                { value: "socks4", label: tr("SOCKS4") },
                { value: "ssh", label: "SSH" },
                ]}
              />
            </Field>

            <Field label={tr("Server")}>
              <div className="grid grid-cols-[1fr_110px] gap-2">
                <TextInput
                  aria-label={tr("Host")}
                  value={form.host}
                  onChange={(e) => set({ host: e.target.value })}
                  onPaste={(e) => {
                    // a whole proxy line pasted here fills in port, username and password too (only on paste)
                    const line = splitProxyLine(e.clipboardData.getData("text"));
                    if (!line) return;
                    e.preventDefault();
                    set({ host: line.host, port: line.port, username: line.user, password: line.pass, ...(line.type ? { type: line.type } : {}) });
                  }}
                  placeholder={tr("Host or IP")}
                  spellCheck={false}
                  required
                />
                <TextInput
                  aria-label={tr("Port")}
                  value={form.port}
                  inputMode="numeric"
                  onChange={(e) => set({ port: e.target.value.replace(/\D/g, "").slice(0, 5) })}
                  placeholder={tr("Port")}
                  required
                />
              </div>
            </Field>

            <Field label={tr("Sign-in")} hint={tr("Only if the proxy needs a username and password.")}>
              <div className="grid gap-2 sm:grid-cols-2">
                <TextInput
                  aria-label={tr("Username")}
                  value={form.username}
                  onChange={(e) => set({ username: e.target.value })}
                  placeholder={tr("Username")}
                  autoComplete="off"
                />
                <TextInput
                  aria-label={tr("Password")}
                  type="password"
                  value={form.password}
                  onChange={(e) => set({ password: e.target.value })}
                  placeholder={tr("Password")}
                  autoComplete="new-password"
                />
              </div>
            </Field>

            <Field label={tr("IP refresh link")} hint={tr("Optional — a link from your provider that gives the proxy a new IP.")}>
              <TextInput
                value={form.changeIpUrl}
                onChange={(e) => set({ changeIpUrl: e.target.value })}
                placeholder="https://…"
                spellCheck={false}
              />
            </Field>
          </form>
        )}

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)} disabled={saving}>
            {tr("Cancel")}
          </button>
          <button type="submit" form="proxy-form" className={btn.primary} disabled={!valid || saving || loading}>
            {saving && <Loader2 size={15} className="animate-spin" />}
            {editId ? tr("Save changes") : tr("Add proxy")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
