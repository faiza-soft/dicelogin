"use client";

import { useEffect, useMemo, useState } from "react";
import QRCode from "qrcode";
import toast from "react-hot-toast";
import { AlertTriangle, Check, Clock, Copy, ImagePlus, Loader2, X } from "lucide-react";
import { formatDay } from "@/components/common/Panel";
import { api, errorMessage } from "@/lib/api";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { Invoice, Payment, PaymentMethod } from "./types";
import { COIN_ICONS } from "@/content/images";

const MAX_BYTES = 3 * 1024 * 1024;
/** coins worth one US dollar: the amount is shown in the coin itself */
const STABLE = new Set(["USDT", "USDC", "BUSD", "FDUSD", "DAI"]);

const amountText = (cents: number, currency: string, coin: string) =>
  STABLE.has(coin) && currency === "USD" ? `${(cents / 100).toFixed(2)} ${coin}` : `${formatMoney(cents, currency)} worth of ${coin}`;

const chip = (on: boolean) =>
  cn(
    "h-9 rounded-md border px-3 text-sm font-medium transition-colors",
    on ? "border-primary bg-primary-soft text-primary" : "border-input bg-card text-foreground hover:border-foreground/30",
  );

type Props = {
  invoice: Invoice & { payment: Payment | null };
  methods: PaymentMethod[];
  /** used when no wallet is set up yet */
  fallback: string;
  onSent: () => void;
};

/** Pay an open invoice in crypto: pick coin → network, pay to the QR / address, then send TxID + screenshot */
export default function PayWithCrypto({ invoice, methods, fallback, onSent }: Props) {
  const coins = useMemo(() => [...new Set(methods.map((m) => m.coin))], [methods]);
  const [coin, setCoin] = useState<string | null>(null);
  const [methodId, setMethodId] = useState<string | null>(null);
  // the QR belongs to one address: a stale one (from another network) is never shown
  const [qrFor, setQrFor] = useState<{ address: string; url: string } | null>(null);
  const [txId, setTxId] = useState("");
  const [shot, setShot] = useState<{ dataUrl: string; name: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const networks = methods.filter((m) => m.coin === coin);
  const method = methods.find((m) => m.id === methodId) ?? null;

  const address = method?.address ?? null;
  useEffect(() => {
    if (!address) return;
    let live = true;
    QRCode.toDataURL(address, { margin: 1, width: 220 })
      .then((url) => live && setQrFor({ address, url }))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [address]);
  const qr = qrFor && qrFor.address === address ? qrFor.url : null;

  const payment = invoice.payment;
  if (payment?.status === "pending") {
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-3 rounded-md border border-warning/30 bg-warning/10 p-4">
          <Clock size={18} className="mt-0.5 shrink-0 text-warning" />
          <div className="min-w-0 text-sm">
            <p className="font-medium text-foreground">We&apos;re checking your payment</p>
            <p className="mt-1 text-muted-foreground">
              Sent {formatDay(payment.createdAt)} · {payment.coin} on {payment.networkLabel}. Your plan starts as soon as we confirm it — you&apos;ll get an
              email.
            </p>
            <p className="mt-2 break-all font-mono text-xs text-foreground">TxID {payment.txId}</p>
          </div>
        </div>
      </div>
    );
  }

  if (methods.length === 0) {
    return <div className="whitespace-pre-line rounded-md border border-border bg-muted/60 p-3 text-sm text-foreground">{fallback}</div>;
  }

  const pickFile = (file: File | undefined) => {
    if (!file) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      toast.error("Use a PNG, JPG or WebP image.");
      return;
    }
    if (file.size > MAX_BYTES) {
      toast.error("The screenshot is too big — 3 MB at most.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setShot({ dataUrl: String(reader.result), name: file.name });
    reader.onerror = () => toast.error("Couldn't read that file.");
    reader.readAsDataURL(file);
  };

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!method || !shot) return;
    setBusy(true);
    try {
      await api(`/billing/invoices/${invoice.id}/payment`, {
        method: "POST",
        body: { methodId: method.id, txId: txId.trim(), screenshot: shot.dataUrl },
        noWorkspace: true,
      });
      toast.success("Sent — we'll check it and email you.");
      setTxId("");
      setShot(null);
      onSent();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    if (!method) return;
    try {
      await navigator.clipboard.writeText(method.address);
      toast.success("Address copied.");
    } catch {
      toast.error("Couldn't copy — select the address and copy it.");
    }
  };

  return (
    <div className="space-y-5">
      {payment?.status === "rejected" && (
        <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
          <X size={16} className="mt-0.5 shrink-0 text-destructive" />
          <div className="min-w-0">
            <p className="font-medium text-foreground">We couldn&apos;t confirm your last payment</p>
            {payment.rejectReason && <p className="mt-0.5 text-muted-foreground">{payment.rejectReason}</p>}
            <p className="mt-0.5 text-muted-foreground">Check the details and send it again below.</p>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">1. Choose a coin</p>
        <div className="flex flex-wrap gap-2">
          {coins.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => {
                setCoin(c);
                const only = methods.filter((m) => m.coin === c);
                setMethodId(only.length === 1 ? only[0].id : null);
              }}
              className={cn(chip(coin === c), "inline-flex items-center gap-2")}
            >
              {COIN_ICONS[c] && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={COIN_ICONS[c]} alt="" width={18} height={18} className="size-[18px]" />
              )}
              {c}
            </button>
          ))}
        </div>
      </div>

      {coin && (
        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">2. Choose the network</p>
          <div className="flex flex-wrap gap-2">
            {networks.map((m) => (
              <button key={m.id} type="button" onClick={() => setMethodId(m.id)} className={chip(methodId === m.id)}>
                {m.networkLabel}
              </button>
            ))}
          </div>
        </div>
      )}

      {method && (
        <>
          <div className="space-y-3">
            <p className="text-sm font-medium text-foreground">3. Pay</p>
            <div className="flex flex-col gap-4 rounded-md border border-border bg-muted/40 p-4 sm:flex-row sm:items-start">
              <div className="mx-auto shrink-0 rounded-md bg-white p-2 sm:mx-0">
                {qr ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={qr} alt={`QR code for the ${method.coin} ${method.networkLabel} address`} width={180} height={180} />
                ) : (
                  <div className="flex h-[180px] w-[180px] items-center justify-center">
                    <Loader2 size={18} className="animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-3 text-sm">
                <div>
                  <p className="text-xs text-muted-foreground">Send exactly</p>
                  <p className="text-lg font-semibold text-foreground">{amountText(invoice.total, invoice.currency, method.coin)}</p>
                  {!STABLE.has(method.coin) && <p className="text-xs text-muted-foreground">at the exchange rate when you pay</p>}
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">
                    {method.coin} address · {method.networkLabel}
                  </p>
                  <div className="mt-1 flex items-start gap-2">
                    <p className="min-w-0 flex-1 break-all rounded-md border border-border bg-card px-2.5 py-2 font-mono text-xs text-foreground">{method.address}</p>
                    <button type="button" onClick={() => void copy()} className="btn-secondary h-9 shrink-0 px-2.5" aria-label="Copy address">
                      <Copy size={14} />
                    </button>
                  </div>
                </div>
                <p className="flex items-start gap-2 rounded-md bg-warning/10 px-2.5 py-2 text-xs text-foreground">
                  <AlertTriangle size={14} className="mt-px shrink-0 text-warning" />
                  <span>
                    Send only <strong>{method.coin}</strong> on <strong>{method.networkLabel}</strong>. Money sent on another network or in another coin is
                    lost.
                  </span>
                </p>
                {method.note && <p className="text-xs text-muted-foreground">{method.note}</p>}
              </div>
            </div>
          </div>

          <form onSubmit={send} className="space-y-3">
            <p className="text-sm font-medium text-foreground">4. After paying, send us the proof</p>
            <label className="block space-y-1.5">
              <span className="text-sm text-foreground">Transaction ID (TxID / hash)</span>
              <input
                value={txId}
                onChange={(e) => setTxId(e.target.value)}
                required
                minLength={10}
                maxLength={300}
                placeholder={method.network === "TRC20" || method.network === "LTC" ? "64 letters and numbers" : "0x… (66 characters)"}
                spellCheck={false}
                autoComplete="off"
                className="h-9 w-full rounded-md border border-input bg-card px-3 font-mono text-xs outline-none focus:border-foreground/40"
              />
              <span className="block text-xs text-muted-foreground">In Binance: Wallet → Transaction history → the withdrawal → TxID. A link to the transaction works too.</span>
            </label>

            <div className="space-y-1.5">
              <span className="text-sm text-foreground">Screenshot of the payment</span>
              {shot ? (
                <div className="flex items-center gap-3 rounded-md border border-border bg-card p-2">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={shot.dataUrl} alt="Your payment screenshot" className="h-16 w-16 rounded object-cover" />
                  <span className="min-w-0 flex-1 truncate text-sm text-foreground">{shot.name}</span>
                  <button type="button" onClick={() => setShot(null)} className="btn-ghost h-8 px-2" aria-label="Remove screenshot">
                    <X size={14} />
                  </button>
                </div>
              ) : (
                <label className="flex cursor-pointer items-center justify-center gap-2 rounded-md border border-dashed border-input bg-card px-3 py-5 text-sm text-muted-foreground hover:border-foreground/30 hover:text-foreground">
                  <ImagePlus size={16} /> Choose an image (PNG, JPG or WebP, up to 3 MB)
                  <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => pickFile(e.target.files?.[0])} />
                </label>
              )}
            </div>

            <button type="submit" disabled={busy || !shot || txId.trim().length < 10} className="btn-primary disabled:opacity-60">
              {busy ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />} I&apos;ve paid — send for checking
            </button>
          </form>
        </>
      )}
    </div>
  );
}
