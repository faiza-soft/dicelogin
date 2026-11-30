"use client";

import { useState } from "react";
import toast from "react-hot-toast";
import { Globe, LogOut, Monitor } from "lucide-react";
import PageHeader from "@/components/common/PageHeader";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { ErrorNote, Loading, formatDateTime } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

type Device = {
  id: string;
  name: string;
  client: "desktop" | "web";
  lastSeenAt: string;
  lastIp: string | null;
  createdAt: string;
  current: boolean;
};

export default function DevicesPage() {
  const { data, error, loading, reload } = useApiData<{ devices: Device[] }>("/auth/devices");
  const [target, setTarget] = useState<Device | "others" | null>(null);
  const [busy, setBusy] = useState(false);

  const signOut = async () => {
    if (!target) return;
    setBusy(true);
    try {
      if (target === "others") {
        const r = await api<{ signedOut: number }>("/auth/devices/sign-out-others", { method: "POST", noWorkspace: true });
        toast.success(r.signedOut ? `Signed out ${r.signedOut} device${r.signedOut > 1 ? "s" : ""}.` : "No other devices were signed in.");
      } else {
        await api(`/auth/devices/${target.id}/sign-out`, { method: "POST", noWorkspace: true });
        toast.success(`${target.name} was signed out.`);
      }
      setTarget(null);
      await reload();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  if (loading && !data) return <Loading />;
  if (error) return <ErrorNote message={error} onRetry={reload} />;
  const devices = data?.devices ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Signed-in devices"
        description="Everywhere your account is signed in. Sign out anything you don't recognise."
        actions={
          devices.length > 1 && (
            <button onClick={() => setTarget("others")} className="btn-secondary">
              <LogOut size={14} /> Sign out all other devices
            </button>
          )
        }
      />
      <ul className="divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
        {devices.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-4 px-5 py-4">
            <span className="flex size-9 items-center justify-center rounded-lg bg-muted text-muted-foreground">
              {d.client === "desktop" ? <Monitor size={17} /> : <Globe size={17} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                {d.name}
                {d.current && <span className="rounded-sm bg-success/10 px-1.5 py-0.5 text-[11px] font-medium text-success">This device</span>}
              </span>
              <span className="block text-xs text-muted-foreground">
                {d.client === "desktop" ? "Desktop app" : "Web"} · last active {formatDateTime(d.lastSeenAt)}
                {d.lastIp ? ` · ${d.lastIp}` : ""}
              </span>
            </span>
            {!d.current && (
              <button onClick={() => setTarget(d)} className="btn-ghost hover:text-destructive">
                Sign out
              </button>
            )}
          </li>
        ))}
      </ul>
      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => !o && setTarget(null)}
        title={target === "others" ? "Sign out all other devices?" : `Sign out ${target?.name ?? ""}?`}
        description="They'll need your password (and two-step code, if on) to sign in again."
        confirmLabel="Sign out"
        busy={busy}
        onConfirm={signOut}
      />
    </div>
  );
}
