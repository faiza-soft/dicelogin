"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Download, Loader2 } from "lucide-react";
import { apiDownload, errorMessage } from "@/lib/api";

/** "Export CSV" above an admin list: the same filters as the list, up to 50,000 rows */
export default function ExportButton({ kind, filters }: { kind: "users" | "invoices" | "payments" | "subscriptions"; filters: Record<string, string | undefined> }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true);
    try {
      await apiDownload(`/admin/export/${kind}`, filters);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <button type="button" onClick={() => void run()} disabled={busy} className="btn-secondary h-9 disabled:opacity-60" title="Download this list (with its filters) as a CSV file">
      {busy ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Export CSV
    </button>
  );
}
