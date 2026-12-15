"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, Loader2, PlugZap } from "lucide-react";
import Pill from "@/components/common/Badge";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

type Field = { key: string; label: string; secret: boolean; help?: string };
export type Gateway = {
  id: string;
  name: string;
  description: string;
  setupHelp: string;
  fields: Field[];
  /** plain fields in full, secrets as "••••a1b2" */
  values: Record<string, string>;
  configured: boolean;
  enabled: boolean;
  updatedBy: string | null;
  updatedAt: string | null;
  webhookUrl: string;
};

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

/** Admin → Billing → Payment gateways: each gateway's credentials (super admins), on or off */
export default function GatewaysTab({ canEdit }: { canEdit: boolean }) {
  const { data, error, reload, setData } = useApiData<{ gateways: Gateway[] }>("/admin/billing/gateways");
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  if (!data) return <Loading className="py-10" />;
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Customers pay an invoice on the gateway&apos;s own page and the plan starts by itself. The credentials are kept encrypted and never shown
        again; only {canEdit ? "you and other super admins" : "a super admin"} can change them. Sending crypto by hand (Payment methods) stays as
        another way to pay.
      </p>
      {data.gateways.map((g) => (
        <GatewayCard key={g.id} gateway={g} canEdit={canEdit} onSaved={(gateways) => setData({ gateways })} />
      ))}
    </div>
  );
}

function GatewayCard({ gateway: g, canEdit, onSaved }: { gateway: Gateway; canEdit: boolean; onSaved: (all: Gateway[]) => void }) {
  const [values, setValues] = useState<Record<string, string>>(() => Object.fromEntries(g.fields.map((f) => [f.key, f.secret ? "" : (g.values[f.key] ?? "")])));
  const [busy, setBusy] = useState<"" | "save" | "test" | "on" | "off" | "remove">("");
  const [removing, setRemoving] = useState(false);
  // turning a gateway off stops customers paying with it: asked first (a double click on "Turn on" lands on "Turn off")
  const [turningOff, setTurningOff] = useState(false);
  const [copied, setCopied] = useState(false);
  // only what was typed: a blank secret keeps the saved one
  const typed = Object.fromEntries(Object.entries(values).filter(([k, v]) => v.trim() && v.trim() !== (g.values[k] ?? "")));
  const changed = Object.keys(typed).length > 0;
  const filled = g.fields.every((f) => (values[f.key] ?? "").trim() || g.values[f.key]);

  const run = async (kind: typeof busy, fn: () => Promise<void>) => {
    setBusy(kind);
    try {
      await fn();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy("");
    }
  };
  const save = (enabled: boolean, kind: typeof busy) =>
    run(kind, async () => {
      const res = await api<{ gateways: Gateway[] }>(`/admin/billing/gateways/${g.id}`, { method: "PUT", noWorkspace: true, body: { enabled, credentials: typed } });
      toast.success(kind === "on" ? `${g.name} is on: customers can pay with it.` : kind === "off" ? `${g.name} is off.` : "Saved.");
      setValues((v) => Object.fromEntries(Object.entries(v).map(([k, x]) => [k, g.fields.find((f) => f.key === k)?.secret ? "" : x])));
      onSaved(res.gateways);
    });
  const test = () =>
    run("test", async () => {
      await api(`/admin/billing/gateways/${g.id}/test`, { method: "POST", noWorkspace: true, body: { credentials: typed } });
      toast.success(`${g.name} accepted the credentials.`);
    });
  const remove = () =>
    run("remove", async () => {
      const res = await api<{ gateways: Gateway[] }>(`/admin/billing/gateways/${g.id}`, { method: "DELETE", noWorkspace: true });
      toast.success(`${g.name}'s credentials are deleted.`);
      setRemoving(false);
      setValues(Object.fromEntries(g.fields.map((f) => [f.key, ""])));
      onSaved(res.gateways);
    });
  const copy = async () => {
    await navigator.clipboard.writeText(g.webhookUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <section className="rounded-lg border border-border bg-card">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <PlugZap size={18} />
          </span>
          <div className="min-w-0">
            <h2 className="font-semibold text-foreground">{g.name}</h2>
            <p className="text-sm text-muted-foreground">{g.description}</p>
          </div>
        </div>
        {g.enabled ? <Pill tone="success">On</Pill> : g.configured ? <Pill tone="neutral">Off</Pill> : <Pill tone="warning">Not set up</Pill>}
      </header>

      <form
        className="space-y-4 px-5 py-4"
        onSubmit={(e) => {
          e.preventDefault();
          void save(g.enabled, "save");
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          {g.fields.map((f) => (
            <label key={f.key} className="block space-y-1.5">
              <span className="text-sm font-medium text-foreground">{f.label}</span>
              <input
                value={values[f.key] ?? ""}
                onChange={(e) => setValues({ ...values, [f.key]: e.target.value })}
                disabled={!canEdit}
                type={f.secret ? "password" : "text"}
                autoComplete="off"
                spellCheck={false}
                placeholder={f.secret && g.values[f.key] ? `${g.values[f.key]} saved — type to replace` : f.help}
                className={field}
              />
              {f.secret && g.values[f.key] && <span className="block text-xs text-muted-foreground">Saved. Leave it blank to keep it.</span>}
            </label>
          ))}
        </div>

        <div className="space-y-1.5">
          <span className="block text-sm font-medium text-foreground">Webhook (callback) address</span>
          <div className="flex gap-2">
            <input readOnly value={g.webhookUrl} className={`${field} font-mono text-xs`} onFocus={(e) => e.target.select()} />
            <button type="button" onClick={() => void copy()} className="btn-secondary h-9 shrink-0 px-3" aria-label="Copy the webhook address">
              {copied ? <Check size={14} /> : <Copy size={14} />}
            </button>
          </div>
          <span className="block text-xs text-muted-foreground">
            Payments tell DiceLogin at this address; it&apos;s sent with every payment, so there&apos;s nothing to paste unless {g.name} asks for it.
            Credentials: {g.setupHelp}
          </span>
        </div>

        {g.updatedAt && (
          <p className="text-xs text-muted-foreground">
            Last changed {formatDateTime(g.updatedAt)}
            {g.updatedBy ? ` by ${g.updatedBy}` : ""}
          </p>
        )}

        {canEdit ? (
          <div className="flex flex-wrap justify-end gap-2">
            {g.configured && (
              <button type="button" onClick={() => setRemoving(true)} disabled={!!busy} className="btn-secondary mr-auto text-destructive">
                Delete credentials
              </button>
            )}
            <button type="button" onClick={() => void test()} disabled={!!busy || !filled} className="btn-secondary">
              {busy === "test" && <Loader2 size={14} className="animate-spin" />}
              Test connection
            </button>
            {changed && (
              <button type="submit" disabled={!!busy} className="btn-secondary">
                {busy === "save" && <Loader2 size={14} className="animate-spin" />}
                Save
              </button>
            )}
            {g.enabled ? (
              <button type="button" onClick={() => setTurningOff(true)} disabled={!!busy} className="btn-secondary">
                {busy === "off" && <Loader2 size={14} className="animate-spin" />}
                Turn off
              </button>
            ) : (
              <button type="button" onClick={() => void save(true, "on")} disabled={!!busy || !filled} className="btn-primary">
                {busy === "on" && <Loader2 size={14} className="animate-spin" />}
                Turn on
              </button>
            )}
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Only a super admin can change gateways.</p>
        )}
      </form>

      <ConfirmDialog
        open={turningOff}
        onOpenChange={(o) => !o && setTurningOff(false)}
        title={`Turn ${g.name} off?`}
        description="Customers can't start a payment with it until you turn it on again. Payments already started still finish."
        confirmLabel="Turn off"
        busy={busy === "off"}
        onConfirm={async () => {
          await save(false, "off");
          setTurningOff(false);
        }}
      />

      <ConfirmDialog
        open={removing}
        onOpenChange={(o) => !o && setRemoving(false)}
        title={`Delete ${g.name}'s credentials?`}
        description="Customers can't pay with it any more. Payments already started still finish only if you enter the credentials again."
        confirmLabel="Delete"
        busy={busy === "remove"}
        onConfirm={() => void remove()}
      />
    </section>
  );
}
