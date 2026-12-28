"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { CheckCircle2, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { api, errorMessage } from "@/lib/api";
import type { CustomPlanWords } from "@/i18n/pages/company";

const field = "w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";
/** a whole number from the address (?profiles=5000), or the fallback */
const num = (v: string | null, fallback: number) => (v && /^\d{1,7}$/.test(v) ? Number(v) : fallback);

/** "Talk to us" on the pricing page: the size they need, so we can send a Custom plan made for it */
export default function CustomPlanForm({ t }: { t: CustomPlanWords }) {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [profiles, setProfiles] = useState(String(num(params.get("profiles"), 5000)));
  const [members, setMembers] = useState(String(num(params.get("members"), 30)));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/public/sales-leads", {
        method: "POST",
        noWorkspace: true,
        body: {
          email: email.trim(),
          name: name.trim(),
          company: company.trim(),
          profiles: Math.max(0, Math.floor(Number(profiles) || 0)),
          members: Math.max(0, Math.floor(Number(members) || 0)),
          message: message.trim(),
          source: params.get("plan") === "custom" ? "pricing-custom" : "contact",
        },
      });
      setSent(true);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <div className="rounded-xl border border-border bg-card p-8 text-center">
        <CheckCircle2 size={28} className="mx-auto text-success" />
        <h3 className="mt-3 text-lg font-semibold text-foreground">{t.thanks}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{t.thanksText}</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">{t.email}</span>
          <input type="email" required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className={`${field} h-9`} />
          <span className="block text-xs text-muted-foreground">{t.emailHint}</span>
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">{t.name}</span>
          <input maxLength={100} value={name} onChange={(e) => setName(e.target.value)} className={`${field} h-9`} />
        </label>
        <label className="space-y-1.5 sm:col-span-2">
          <span className="text-sm font-medium text-foreground">{t.company}</span>
          <input maxLength={120} value={company} onChange={(e) => setCompany(e.target.value)} className={`${field} h-9`} />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">{t.profiles}</span>
          <input type="number" min={1} max={1000000} required value={profiles} onChange={(e) => setProfiles(e.target.value)} className={`${field} h-9`} />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">{t.members}</span>
          <input type="number" min={0} max={10000} value={members} onChange={(e) => setMembers(e.target.value)} className={`${field} h-9`} />
        </label>
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-foreground">{t.message}</span>
        <textarea
          maxLength={5000}
          rows={4}
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          placeholder={t.messagePlaceholder}
          className={`${field} py-2`}
        />
      </label>
      <button type="submit" disabled={busy} className="btn-primary disabled:opacity-60">
        {busy && <Loader2 size={14} className="animate-spin" />} {t.submit}
      </button>
    </form>
  );
}
