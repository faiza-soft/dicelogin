"use client";

import { useState } from "react";
import { CheckCircle2, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { api, errorMessage } from "@/lib/api";

const field = "w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

export default function AbuseForm() {
  const [reporterEmail, setReporterEmail] = useState("");
  const [targetEmail, setTargetEmail] = useState("");
  const [category, setCategory] = useState("fraud");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/public/abuse", {
        method: "POST",
        noWorkspace: true,
        body: { reporterEmail: reporterEmail.trim(), targetEmail: targetEmail.trim(), category, details: details.trim() },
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
        <h2 className="mt-3 text-lg font-semibold text-foreground">Thank you</h2>
        <p className="mt-1 text-sm text-muted-foreground">We review every report. If we need more details we&apos;ll email you.</p>
      </div>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-card p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">Your email</span>
          <input type="email" required value={reporterEmail} onChange={(e) => setReporterEmail(e.target.value)} className={`${field} h-9`} />
        </label>
        <label className="space-y-1.5">
          <span className="text-sm font-medium text-foreground">What kind of misuse?</span>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className={`${field} h-9`}>
            <option value="fraud">Fraud or scam</option>
            <option value="spam">Spam</option>
            <option value="account-takeover">Someone used my account</option>
            <option value="other">Something else</option>
          </select>
        </label>
      </div>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-foreground">DiceLogin account involved (if you know it)</span>
        <input type="email" value={targetEmail} onChange={(e) => setTargetEmail(e.target.value)} placeholder="email@example.com" className={`${field} h-9`} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium text-foreground">What happened?</span>
        <textarea
          required
          minLength={20}
          maxLength={5000}
          rows={6}
          value={details}
          onChange={(e) => setDetails(e.target.value)}
          placeholder="Dates, links, and anything that helps us look into it."
          className={`${field} py-2`}
        />
      </label>
      <button type="submit" disabled={busy || details.trim().length < 20} className="btn-primary disabled:opacity-60">
        {busy && <Loader2 size={14} className="animate-spin" />} Send report
      </button>
    </form>
  );
}
