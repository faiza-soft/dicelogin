"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Loader2 } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import NoAccess from "@/components/common/RoleGate";
import { ErrorNote, Loading, Panel } from "@/components/common/Panel";
import { useAuth } from "@/provider/authProvider";
import { api, errorMessage } from "@/lib/api";
import { canOpen } from "@/lib/roles";
import { useApiData } from "@/lib/useApiData";
import StaffSecurityPanel from "@/features/admin/StaffSecurityPanel";

const NETWORKS = [
  ["x", "X (Twitter)", "https://x.com/dicelogin"],
  ["facebook", "Facebook", "https://facebook.com/dicelogin"],
  ["linkedin", "LinkedIn", "https://linkedin.com/company/dicelogin"],
  ["youtube", "YouTube", "https://youtube.com/@dicelogin"],
  ["github", "GitHub", "https://github.com/dicelogin"],
  ["discord", "Discord", "https://discord.gg/…"],
  ["telegram", "Telegram", "https://t.me/dicelogin"],
] as const;
type Network = (typeof NETWORKS)[number][0];

type Site = {
  contactEmail: string;
  alertEmail: string;
  billingInstructions: string;
  social: Record<Network, string>;
};
type Data = { site: Site; fallbacks: { alertEmail: string | null; billingInstructions: string | null } };

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
      {hint && <span className="block text-xs text-subtle-foreground">{hint}</span>}
    </label>
  );
}

export default function AdminSettingsPage() {
  const { user } = useAuth();
  const allowed = canOpen(user?.role, "settings");
  const { data, error, loading, reload } = useApiData<Data>(allowed ? "/admin/system/site" : null);
  const [form, setForm] = useState<Site | null>(null);
  const [busy, setBusy] = useState(false);

  if (!allowed) return <NoAccess />;
  if (loading && !data) return <Loading />;
  if (error || !data) return <ErrorNote message={error ?? "Could not load the settings."} onRetry={reload} />;

  const value = form ?? data.site;
  const set = <K extends keyof Site>(k: K, v: Site[K]) => setForm({ ...value, [k]: v });
  const setSocial = (n: Network, v: string) => set("social", { ...value.social, [n]: v });
  const dirty = form !== null && JSON.stringify(form) !== JSON.stringify(data.site);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/admin/system/site", { method: "PUT", body: value, noWorkspace: true });
      toast.success("Settings saved. The website shows them within a minute.");
      setForm(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-6">
      <PageHeader
        title="Settings"
        description="Contact details, staff alerts, payment instructions and social links — no redeploy needed."
        actions={
          <button type="submit" disabled={busy || !dirty} className="btn-primary">
            {busy && <Loader2 size={14} className="animate-spin" />} Save changes
          </button>
        }
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Contact" description="Where customers and staff are reached.">
          <div className="space-y-4">
            <Field label="Support email" hint="Shown in the website footer, on the contact page, on invoices and in payment instructions.">
              <input type="email" required value={value.contactEmail} onChange={(e) => set("contactEmail", e.target.value)} className={field} />
            </Field>
            <Field
              label="Staff alerts email"
              hint={
                data.fallbacks.alertEmail
                  ? `New payments, support tickets and abuse reports. Empty = ${data.fallbacks.alertEmail} (BILLING_ALERT_EMAIL).`
                  : "New payments, support tickets and abuse reports. Empty = no alerts."
              }
            >
              <input type="email" value={value.alertEmail} onChange={(e) => set("alertEmail", e.target.value)} className={field} />
            </Field>
          </div>
        </Panel>

        <Panel title="Payment instructions" description="Shown to customers with every unpaid invoice, under the payment methods.">
          <textarea
            rows={6}
            maxLength={3000}
            value={value.billingInstructions}
            onChange={(e) => set("billingInstructions", e.target.value)}
            placeholder={data.fallbacks.billingInstructions ?? "e.g. Pay with one of the wallets above, then send the transaction ID. Bank transfer? Write to support."}
            className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm outline-none focus:border-foreground/40"
          />
          <p className="mt-1 text-xs text-subtle-foreground">
            {data.fallbacks.billingInstructions ? "Empty = the BILLING_INSTRUCTIONS text (shown above in grey)." : "Empty = a short default that points to the support email."}
          </p>
        </Panel>
      </div>

      <StaffSecurityPanel />

      <Panel title="Social links" description="Shown in the website footer. Leave a field empty to hide that network.">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {NETWORKS.map(([n, label, placeholder]) => (
            <Field key={n} label={label}>
              <input type="url" value={value.social[n] ?? ""} placeholder={placeholder} onChange={(e) => setSocial(n, e.target.value)} className={field} />
            </Field>
          ))}
        </div>
      </Panel>
    </form>
  );
}
