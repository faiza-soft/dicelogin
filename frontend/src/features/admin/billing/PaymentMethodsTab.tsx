"use client";

import { useRef, useState } from "react";
import toast from "react-hot-toast";
import { ImagePlus, Loader2, Pencil, Plus, QrCode, Trash2, Wallet, X } from "lucide-react";
import Pill from "@/components/common/Badge";
import ConfirmDialog from "@/components/common/ConfirmDialog";
import { ErrorNote } from "@/components/common/Panel";
import DataTable, { type Column } from "@/features/admin/ui/DataTable";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { api, errorMessage } from "@/lib/api";
import { useApiData } from "@/lib/useApiData";

type Method = {
  id: string;
  coin: string;
  network: string;
  networkLabel: string;
  address: string;
  note: string;
  active: boolean;
  sortOrder: number;
  /** the wallet's own QR code (data: URL), or null */
  qrImage: string | null;
};

export const NETWORK_OPTIONS = [
  { id: "TRC20", label: "Tron (TRC20)" },
  { id: "BEP20", label: "BNB Smart Chain (BEP20)" },
  { id: "ERC20", label: "Ethereum (ERC20)" },
  { id: "LTC", label: "Litecoin" },
] as const;

/** The coins we take and the networks each can be sent on — the same rules the backend checks */
export const COIN_NETWORKS: Record<string, string[]> = {
  USDT: ["TRC20", "BEP20", "ERC20"],
  USDC: ["BEP20", "ERC20"],
  TRX: ["TRC20"],
  BNB: ["BEP20"],
  ETH: ["ERC20"],
  LTC: ["LTC"],
};
const COINS = Object.keys(COIN_NETWORKS);
const networkName = (id: string) => NETWORK_OPTIONS.find((n) => n.id === id)?.label ?? id;

/** same limit as the backend */
const QR_MAX = 3 * 1024 * 1024;

const field = "h-9 w-full rounded-md border border-input bg-card px-3 text-sm outline-none focus:border-foreground/40";

type Form = { coin: string; network: string; address: string; note: string; sortOrder: string; qrImage: string | null };
const blank: Form = { coin: "USDT", network: "TRC20", address: "", note: "", sortOrder: "0", qrImage: null };

const methodColumns: Column<Method>[] = [
  {
    key: "coin",
    header: "Coin",
    mobile: "title",
    cell: (m) => (
      <span className="flex items-center gap-3">
        {m.qrImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={m.qrImage} alt={`QR code for ${m.coin} on ${m.networkLabel}`} className="size-12 shrink-0 rounded border border-border bg-white object-contain" />
        ) : (
          <span className="flex size-12 shrink-0 items-center justify-center rounded border border-dashed border-border text-muted-foreground" title="Made from the address">
            <QrCode size={18} />
          </span>
        )}
        <span className="font-medium text-foreground">{m.coin}</span>
      </span>
    ),
  },
  { key: "network", header: "Network", className: "text-muted-foreground", cell: (m) => m.networkLabel },
  {
    key: "address",
    header: "Address",
    className: "max-w-[320px]",
    cell: (m) => (
      <>
        <span className="block break-all font-mono text-xs text-foreground">{m.address}</span>
        {m.note && <span className="block text-xs text-muted-foreground">{m.note}</span>}
      </>
    ),
  },
  { key: "status", header: "Status", cell: (m) => <Pill tone={m.active ? "success" : "neutral"}>{m.active ? "Shown" : "Off"}</Pill> },
];

/** Whether customers can send crypto to these wallets by hand (off by default; the gateways are the usual way) */
function ManualSwitch({ canSwitch }: { canSwitch: boolean }) {
  const { data, setData } = useApiData<{ enabled: boolean }>("/admin/billing/manual-payments");
  const [busy, setBusy] = useState(false);
  const flip = async () => {
    if (!data) return;
    setBusy(true);
    try {
      const res = await api<{ enabled: boolean }>("/admin/billing/manual-payments", { method: "PUT", body: { enabled: !data.enabled }, noWorkspace: true });
      setData({ enabled: res.enabled });
      toast.success(res.enabled ? "Customers can send crypto by hand again." : "Sending by hand is off.");
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };
  if (!data) return null;
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="flex items-center gap-2 font-medium text-foreground">
          Sending by hand <Pill tone={data.enabled ? "success" : "neutral"}>{data.enabled ? "On" : "Off"}</Pill>
        </p>
        <p className="text-sm text-muted-foreground">
          {data.enabled
            ? "Customers see the wallets below with every open invoice and send us the TxID and a screenshot."
            : "Customers don't see these wallets; they pay on a payment gateway's page. Payments already sent can still be checked."}
        </p>
      </div>
      {canSwitch && (
        <button onClick={() => void flip()} disabled={busy} className={data.enabled ? "btn-secondary shrink-0" : "btn-primary shrink-0"}>
          {busy && <Loader2 size={14} className="animate-spin" />}
          {data.enabled ? "Turn off" : "Turn on"}
        </button>
      )}
    </div>
  );
}

export default function PaymentMethodsTab({ canWrite, canSwitch }: { canWrite: boolean; canSwitch: boolean }) {
  const { data, error, loading, reload } = useApiData<{ methods: Method[] }>("/admin/billing/payment-methods");
  /** the add / edit window: null = closed, "new" = add */
  const [open, setOpen] = useState<Method | "new" | null>(null);
  const [removing, setRemoving] = useState<Method | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async (path: string, method: "POST" | "PATCH" | "DELETE", body: unknown, done: string) => {
    setBusy(true);
    try {
      const res = await api<{ removed?: boolean }>(path, { method, body, noWorkspace: true });
      toast.success(method === "DELETE" && res.removed === false ? "Turned off — it was used for payments, so it stays in the history." : done);
      await reload();
      return true;
    } catch (err) {
      toast.error(errorMessage(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const methods = data?.methods ?? [];

  return (
    <div className="space-y-4">
      <ManualSwitch canSwitch={canSwitch} />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">Payment methods</h2>
          <p className="text-sm text-muted-foreground">Customers see the ones that are on when they pay an invoice: the coin, network, address and QR code.</p>
        </div>
        {canWrite && (
          <button onClick={() => setOpen("new")} className="btn-primary">
            <Plus size={14} /> Add payment method
          </button>
        )}
      </div>

      {error && <ErrorNote message={error} onRetry={reload} />}
      <DataTable
        rows={methods}
        rowKey={(m) => m.id}
        columns={methodColumns}
        loading={loading && !data}
        empty={{ icon: Wallet, title: "No payment methods", description: "Customers see the payment instructions text until you add one." }}
        actions={
          canWrite
            ? (m) => (
                <span className="flex justify-end gap-1">
                  <button
                    onClick={() => void call(`/admin/billing/payment-methods/${m.id}`, "PATCH", { active: !m.active }, m.active ? "Hidden from customers." : "Shown to customers.")}
                    disabled={busy}
                    className="btn-ghost h-8 px-2"
                  >
                    {m.active ? "Turn off" : "Turn on"}
                  </button>
                  <button onClick={() => setOpen(m)} className="btn-ghost h-8 px-2" aria-label={`Edit ${m.coin} ${m.networkLabel}`}>
                    <Pencil size={14} />
                  </button>
                  <button
                    onClick={() => setRemoving(m)}
                    disabled={busy}
                    className="btn-ghost h-8 px-2 hover:text-destructive"
                    aria-label={`Delete ${m.coin} ${m.networkLabel}`}
                  >
                    <Trash2 size={14} />
                  </button>
                </span>
              )
            : undefined
        }
        minWidth={860}
      />

      {open && (
        <MethodDialog
          method={open === "new" ? null : open}
          busy={busy}
          onClose={() => setOpen(null)}
          onSave={async (body) => {
            const ok =
              open === "new"
                ? await call("/admin/billing/payment-methods", "POST", body, "Payment method added.")
                : await call(`/admin/billing/payment-methods/${open.id}`, "PATCH", body, "Saved.");
            if (ok) setOpen(null);
          }}
        />
      )}

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(o) => !o && !busy && setRemoving(null)}
        title={removing ? `Delete ${removing.coin} on ${removing.networkLabel}?` : ""}
        description="Customers won't see it any more. If someone has already paid with it, it's turned off instead, so their payment keeps its record."
        confirmLabel="Delete"
        busy={busy}
        onConfirm={async () => {
          if (!removing) return;
          if (await call(`/admin/billing/payment-methods/${removing.id}`, "DELETE", undefined, "Deleted.")) setRemoving(null);
        }}
      />
    </div>
  );
}

/** Add or edit one method: coin → its networks, the address, and the wallet's QR code screenshot */
function MethodDialog({
  method,
  busy,
  onClose,
  onSave,
}: {
  method: Method | null;
  busy: boolean;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [form, setForm] = useState<Form>(
    method
      ? { coin: method.coin, network: method.network, address: method.address, note: method.note, sortOrder: String(method.sortOrder), qrImage: method.qrImage }
      : blank,
  );
  const file = useRef<HTMLInputElement>(null);
  // an old method may use a coin that isn't in the list any more: keep it choosable
  const coins = COINS.includes(form.coin) ? COINS : [form.coin, ...COINS];
  const networks = COIN_NETWORKS[form.coin] ?? NETWORK_OPTIONS.map((n) => n.id);

  const pickCoin = (coin: string) => {
    const allowed = COIN_NETWORKS[coin] ?? [];
    setForm((f) => ({ ...f, coin, network: allowed.includes(f.network) ? f.network : (allowed[0] ?? f.network) }));
  };

  const pickQr = (f: File | undefined) => {
    if (!f) return;
    if (!/^image\/(png|jpeg|webp)$/.test(f.type)) return void toast.error("Choose a PNG, JPG or WebP image.");
    if (f.size > QR_MAX) return void toast.error("The image is over 3 MB.");
    const reader = new FileReader();
    reader.onload = () => setForm((x) => ({ ...x, qrImage: String(reader.result) }));
    reader.onerror = () => toast.error("Couldn't read that image.");
    reader.readAsDataURL(f);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body: Record<string, unknown> = {
      coin: form.coin,
      network: form.network,
      address: form.address.trim(),
      note: form.note.trim(),
      sortOrder: Number(form.sortOrder) || 0,
    };
    // the image is sent only when it changed (it can be a few MB)
    if (!method ? form.qrImage : form.qrImage !== method.qrImage) body.qrImage = form.qrImage;
    await onSave(body);
  };

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{method ? `Edit ${method.coin} · ${method.networkLabel}` : "Add a payment method"}</DialogTitle>
            <DialogDescription>
              {method ? "Payments already sent keep the address they were paid to." : "Customers pay to this address. Copy it from your wallet or exchange (e.g. Binance → Deposit)."}
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">Coin</span>
              <select aria-label="Coin" value={form.coin} onChange={(e) => pickCoin(e.target.value)} className={field}>
                {coins.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">Network</span>
              <select aria-label="Network" value={form.network} onChange={(e) => setForm({ ...form, network: e.target.value })} className={field}>
                {networks.map((n) => (
                  <option key={n} value={n}>
                    {networkName(n)}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1.5 sm:col-span-2">
              <span className="text-sm font-medium text-foreground">Payment address</span>
              <input
                aria-label="Payment address"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                required
                minLength={20}
                maxLength={120}
                spellCheck={false}
                placeholder={form.network === "TRC20" ? "T…" : form.network === "LTC" ? "L…, M… or ltc1…" : "0x…"}
                className={`${field} font-mono text-xs`}
              />
            </label>

            <div className="space-y-1.5 sm:col-span-2">
              <span className="text-sm font-medium text-foreground">QR code (screenshot)</span>
              <div className="flex items-center gap-3 rounded-md border border-dashed border-border p-3">
                {form.qrImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={form.qrImage} alt="QR code preview" className="size-20 shrink-0 rounded border border-border bg-white object-contain" />
                ) : (
                  <span className="flex size-20 shrink-0 items-center justify-center rounded bg-muted text-muted-foreground">
                    <QrCode size={22} />
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <p className="text-xs text-muted-foreground">
                    {form.qrImage
                      ? "Customers see this QR code. It must be for the same address."
                      : "Optional. Without one, customers see a QR code made from the address."}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => file.current?.click()} className="btn-secondary h-8 px-3 text-xs">
                      <ImagePlus size={14} /> {form.qrImage ? "Change image" : "Upload image"}
                    </button>
                    {form.qrImage && (
                      <button type="button" onClick={() => setForm({ ...form, qrImage: null })} className="btn-ghost h-8 px-2 text-xs hover:text-destructive">
                        <X size={14} /> Remove
                      </button>
                    )}
                  </div>
                  <input
                    ref={file}
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    aria-label="QR code image"
                    className="hidden"
                    onChange={(e) => {
                      pickQr(e.target.files?.[0]);
                      e.target.value = "";
                    }}
                  />
                </div>
              </div>
            </div>

            <label className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">Note for customers (optional)</span>
              <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} maxLength={200} className={field} />
            </label>
            <label className="space-y-1.5">
              <span className="text-sm font-medium text-foreground">Order</span>
              <input type="number" min={0} max={1000} value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} className={field} />
            </label>
          </div>
          <p className="text-xs text-muted-foreground">Double-check the address and network: a wrong one sends customers&apos; money somewhere you can&apos;t get it back.</p>

          <DialogFooter>
            <button type="button" onClick={onClose} disabled={busy} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="btn-primary disabled:opacity-60">
              {busy && <Loader2 size={14} className="animate-spin" />} {method ? "Save" : "Add"}
            </button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
