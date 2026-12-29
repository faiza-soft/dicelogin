"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Loader2, Plus, ShieldCheck } from "lucide-react";
import api from "@/lib/api";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

/** IPv4 / IPv6 address, optionally with a /bits range (the API checks it properly) */
const looksLikeRule = (s: string) => /^[0-9a-f:.]+(\/\d{1,3})?$/i.test(s) && (s.includes(".") || s.includes(":"));

/** "::ffff:1.2.3.4" → "1.2.3.4" */
const plainIp = (ip: string | null) => (ip ? ip.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "") : null);

/** Where members may use the team from. Admins see it; only the owner changes it. */
export default function AllowedIpsCard({ isOwner }: { isOwner: boolean }) {
  const [saved, setSaved] = useState<string[] | null>(null);
  const [text, setText] = useState("");
  const [yourIp, setYourIp] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let alive = true;
    api
      .get("/team/settings")
      .then(({ data }) => {
        if (!alive) return;
        setSaved(data.allowedIps ?? []);
        setText((data.allowedIps ?? []).join("\n"));
        setYourIp(plainIp(data.yourIp));
      })
      .catch(() => alive && setSaved([]));
    return () => {
      alive = false;
    };
  }, []);

  const lines = text
    .split(/[\s,]+/)
    .map((l) => l.trim())
    .filter(Boolean);
  const bad = lines.filter((l) => !looksLikeRule(l));
  const changed = saved !== null && lines.join("\n") !== saved.join("\n");

  const save = async () => {
    setSaving(true);
    try {
      const { data } = await api.put("/team/settings", { allowedIps: lines });
      setSaved(data.allowedIps);
      setText(data.allowedIps.join("\n"));
      toast.success(data.allowedIps.length ? tr("Members can now use the team only from these addresses") : tr("Members can use the team from anywhere"));
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not save."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div>
          <h2 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <ShieldCheck size={16} className="text-muted-foreground" /> {tr("Allowed IP addresses")}
          </h2>
          <p className="mt-0.5 text-sm text-muted-foreground">
            {tr("Members can use this team only from these addresses (an office or a VPN). Empty: from anywhere. The owner is never blocked.")}
          </p>
        </div>
      </header>
      {saved === null ? (
        <div className="flex justify-center py-8 text-muted-foreground">
          <Loader2 size={18} className="animate-spin" />
        </div>
      ) : (
        <div className="space-y-3 px-5 py-4">
          <textarea
            aria-label={tr("Allowed IP addresses")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            readOnly={!isOwner}
            rows={Math.min(8, Math.max(3, lines.length + 1))}
            placeholder={"203.0.113.7\n198.51.100.0/24"}
            className={cn(
              "custom-scrollbar w-full max-w-md rounded-md border border-input bg-background px-3 py-2 font-mono text-sm text-foreground outline-none focus:border-primary",
              !isOwner && "opacity-70",
            )}
          />
          {bad.length > 0 && <p className="text-xs text-destructive">{tr("Not an address or range: {value}", { value: bad.slice(0, 3).join(", ") })}</p>}
          {yourIp && (
            <p className="text-xs text-muted-foreground">
              {tr("Your address now:")} <span className="font-mono text-foreground">{yourIp}</span>
            </p>
          )}
          {isOwner ? (
            <div className="flex flex-wrap gap-2">
              {yourIp && !lines.includes(yourIp) && (
                <button type="button" className={btn.ghost} onClick={() => setText((t) => (t.trim() ? `${t.trim()}\n${yourIp}` : yourIp))}>
                  <Plus size={14} /> {tr("Add my IP")}
                </button>
              )}
              <button type="button" className={btn.primary} onClick={save} disabled={saving || !changed || bad.length > 0}>
                {saving && <Loader2 size={15} className="animate-spin" />} {tr("Save")}
              </button>
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{tr("Only the team owner can change this list.")}</p>
          )}
        </div>
      )}
    </section>
  );
}
