"use client";

import { useCallback, useEffect, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { Globe, Loader2, LogOut, Monitor } from "lucide-react";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { listDevices, signOutDevice, signOutOtherDevices, type SignedInDevice } from "@/services/auth.service";
import { tr, trn } from "@/i18n/t";

const ago = (iso: string) => {
  const min = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (min < 2) return tr("Active now");
  if (min < 60) return tr("{n} min ago", { n: min });
  const h = Math.round(min / 60);
  if (h < 24) return tr("{n} h ago", { n: h });
  const d = Math.round(h / 24);
  return d < 7 ? trn(d, "{n} day ago", "{n} days ago") : new Date(iso).toLocaleDateString();
};

const errorMessage = (err: unknown, fallback: string) =>
  (err as AxiosError<{ message?: string }>).response?.data?.message || fallback;

/** Settings → Account: কোন কোন device-এ login করা, sign out */
export default function DevicesSection() {
  const [devices, setDevices] = useState<SignedInDevice[] | null>(null);
  const [confirm, setConfirm] = useState<{ kind: "one"; device: SignedInDevice } | { kind: "others" } | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setDevices(await listDevices());
    } catch {
      setDevices([]);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  const run = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      if (confirm.kind === "one") {
        await signOutDevice(confirm.device.id);
        toast.success(tr("Signed out of {name}", { name: confirm.device.name }));
      } else {
        const { signedOut } = await signOutOtherDevices();
        toast.success(signedOut ? tr("Signed out everywhere else") : tr("No other devices were signed in"));
      }
      setConfirm(null);
      void load();
    } catch (err) {
      toast.error(errorMessage(err, tr("Could not sign out.")));
    } finally {
      setBusy(false);
    }
  };

  const others = devices?.filter((d) => !d.current) ?? [];

  return (
    <div className="space-y-3">
      {devices === null ? (
        <span className="inline-flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 size={14} className="animate-spin" /> {tr("Loading…")}
        </span>
      ) : devices.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          {tr("No devices to show yet. Devices appear here after you sign in again.")}
        </p>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-md border border-border">
          {devices.map((d) => {
            const Icon = d.client === "desktop" ? Monitor : Globe;
            return (
              <li key={d.id} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground">
                  <Icon size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                    <span className="truncate">{d.name}</span>
                    {d.current && (
                      <span className="rounded-sm bg-success/15 px-1.5 py-0.5 text-[11px] font-medium text-success">{tr("This device")}</span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {d.client === "desktop" ? tr("Desktop app") : tr("Web browser")} · {d.current ? tr("Active now") : ago(d.lastSeenAt)}
                    {d.lastIp ? ` · ${d.lastIp}` : ""}
                  </p>
                </div>
                {!d.current && (
                  <button
                    onClick={() => setConfirm({ kind: "one", device: d })}
                    className={cn(btn.ghost, "h-8 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive")}
                  >
                    <LogOut size={13} /> {tr("Sign out")}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      <button onClick={() => setConfirm({ kind: "others" })} className={btn.secondary}>
        <LogOut size={15} /> {tr("Sign out all other devices")}
      </button>

      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm?.kind === "one" ? tr("Sign out of {name}?", { name: confirm.device.name }) : tr("Sign out all other devices?")}
        description={
          confirm?.kind === "one"
            ? tr("DiceLogin on that device signs out right away. Browsers already open there keep running until closed.")
            : others.length
              ? trn(others.length, "{n} other device, including sign-ins from before this list existed, will be signed out right away. This device stays signed in.", "{n} other devices, including sign-ins from before this list existed, will be signed out right away. This device stays signed in.")
              : tr("Every other device, including sign-ins from before this list existed, will be signed out right away. This device stays signed in.")
        }
        confirmLabel={tr("Sign out")}
        busy={busy}
        onConfirm={run}
      />
    </div>
  );
}
