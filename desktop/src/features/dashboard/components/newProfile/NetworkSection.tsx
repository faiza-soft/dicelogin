"use client";

import { useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { CircleCheck, CircleX, ClipboardPaste, Loader2, Wifi } from "lucide-react";
import api from "@/lib/api";
import { parseProxy, splitProxyLine, useProfileStore, type ProxyType } from "@/store/createNewProfileStore";
import { FormRow, Segmented, TextInput } from "./fields";
import SavedProxyPicker from "./SavedProxyPicker";
import BackupProxiesPicker from "./BackupProxiesPicker";
import { reputationNote } from "@/lib/proxyReputation";
import { tr } from "@/i18n/t";

type TestResult = { ok: true; ip: string; place: string; reputation: ReturnType<typeof reputationNote> } | { ok: false; error: string };

export default function NetworkSection() {
  const s = useProfileStore();
  const [paste, setPaste] = useState("");
  const [testing, setTesting] = useState(false);
  const [result, setResult] = useState<TestResult | null>(null);

  const applyPaste = (value: string) => {
    setPaste(value);
    const parsed = parseProxy(value);
    if (!parsed) return;
    s.set({
      proxyHost: parsed.host,
      proxyPort: parsed.port,
      proxyUser: parsed.user,
      proxyPass: parsed.pass,
      ...(parsed.type ? { proxyType: parsed.type } : {}),
    });
    setResult(null);
    toast.success(tr("Proxy details filled in"));
  };

  const test = async () => {
    setTesting(true);
    setResult(null);
    try {
      const { data } = await api.post("/proxy/check-proxy", {
        type: s.proxyType,
        host: s.proxyHost.trim(),
        port: Number(s.proxyPort),
        username: s.proxyUser || null,
        password: s.proxyPass || null,
      });
      if (data.success) {
        const place = [data.city, data.region, data.country?.toUpperCase()].filter(Boolean).join(", ");
        setResult({ ok: true, ip: data.ip, place, reputation: reputationNote(data.spamListsChecked ? data.spamLists ?? [] : null, data.knownProxy) });
      } else {
        setResult({ ok: false, error: data.error || tr("The proxy did not respond.") });
      }
    } catch (err) {
      setResult({
        ok: false,
        error: (err as AxiosError<{ message?: string; error?: string }>).response?.data?.message || tr("Could not test the proxy."),
      });
    } finally {
      setTesting(false);
    }
  };

  const canTest = s.proxyHost.trim() && /^\d+$/.test(s.proxyPort);

  return (
    <div className="divide-y divide-border">
      <FormRow label={tr("Connection")} hint={tr("Profiles without a proxy use your own internet connection.")}>
        <Segmented
          ariaLabel={tr("Connection")}
          value={s.proxyMode}
          onChange={(v) => {
            s.set({ proxyMode: v });
            setResult(null);
          }}
          options={[
            { value: "none", label: tr("Direct") },
            { value: "saved", label: tr("Saved proxy") },
            { value: "custom", label: tr("New proxy") },
          ]}
        />
      </FormRow>

      {s.proxyMode === "saved" && (
        <FormRow label={tr("Proxy")} hint={tr("From your Proxies page. Editing it there updates this profile too.")}>
          <SavedProxyPicker />
        </FormRow>
      )}

      {s.proxyMode === "custom" && (
        <>
          <FormRow label={tr("Quick paste")} hint={tr("Paste a full proxy line and we'll split it for you.")} htmlFor="proxy-paste">
            <div className="relative">
              <ClipboardPaste size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle-foreground" />
              <TextInput
                id="proxy-paste"
                value={paste}
                onChange={(e) => applyPaste(e.target.value)}
                placeholder={tr("socks5://user:pass@203.0.113.10:1080  or  host:port:user:pass")}
                className="pl-9 font-mono text-xs"
                spellCheck={false}
              />
            </div>
          </FormRow>

          <FormRow label={tr("Protocol")}>
            <Segmented<ProxyType>
              ariaLabel={tr("Proxy protocol")}
              value={s.proxyType}
              onChange={(v) => s.set({ proxyType: v })}
              options={[
                { value: "http", label: "HTTP" },
                { value: "https", label: "HTTPS" },
                { value: "socks5", label: "SOCKS5" },
                { value: "socks4", label: tr("SOCKS4") },
                { value: "ssh", label: "SSH" },
              ]}
            />
          </FormRow>

          <FormRow label={tr("Server")} htmlFor="proxy-host">
            <div className="grid grid-cols-[1fr_110px] gap-2">
              <TextInput
                id="proxy-host"
                value={s.proxyHost}
                onChange={(e) => s.set({ proxyHost: e.target.value })}
                onPaste={(e) => {
                  // a whole proxy line pasted here fills in port, username and password too (only on paste —
                  // typing "1.2.3.4:8080" key by key must not split halfway)
                  const line = splitProxyLine(e.clipboardData.getData("text"));
                  if (!line) return;
                  e.preventDefault();
                  s.set({
                    proxyHost: line.host,
                    proxyPort: line.port,
                    proxyUser: line.user,
                    proxyPass: line.pass,
                    ...(line.type ? { proxyType: line.type } : {}),
                  });
                  setResult(null);
                  toast.success(tr("Proxy details filled in"));
                }}
                placeholder={tr("Host or IP")}
                spellCheck={false}
              />
              <TextInput
                aria-label={tr("Port")}
                value={s.proxyPort}
                inputMode="numeric"
                onChange={(e) => s.set({ proxyPort: e.target.value.replace(/\D/g, "").slice(0, 5) })}
                placeholder={tr("Port")}
              />
            </div>
          </FormRow>

          <FormRow label={tr("Sign-in")} hint={tr("Only if your proxy needs a username and password.")}>
            <div className="grid gap-2 sm:grid-cols-2">
              <TextInput
                aria-label={tr("Proxy username")}
                value={s.proxyUser}
                onChange={(e) => s.set({ proxyUser: e.target.value })}
                placeholder={tr("Username")}
                autoComplete="off"
              />
              <TextInput
                aria-label={tr("Proxy password")}
                type="password"
                value={s.proxyPass}
                onChange={(e) => s.set({ proxyPass: e.target.value })}
                placeholder={tr("Password")}
                autoComplete="new-password"
              />
            </div>
          </FormRow>

          <FormRow label={tr("Test")} hint={tr("Checks the address the internet sees through this proxy.")}>
            <div className="space-y-2">
              <button
                type="button"
                onClick={test}
                disabled={!canTest || testing}
                className="inline-flex h-9 items-center gap-2 rounded-md border border-border bg-card px-3.5 text-sm font-medium text-foreground hover:bg-accent disabled:opacity-50"
              >
                {testing ? <Loader2 size={15} className="animate-spin" /> : <Wifi size={15} />}
                {testing ? tr("Testing…") : tr("Test connection")}
              </button>
              {result &&
                (result.ok ? (
                  <div className="flex items-start gap-2.5 rounded-md border border-success/30 bg-success/10 p-3 text-sm">
                    <CircleCheck size={16} className="mt-0.5 text-success" />
                    <div>
                      <p className="font-medium text-foreground">{tr("Connected · {ip}", { ip: result.ip })}</p>
                      {result.place && <p className="text-xs text-muted-foreground">{result.place}</p>}
                      {result.reputation && (
                        <p className={result.reputation.warn ? "text-xs text-warning" : "text-xs text-muted-foreground"}>
                          {result.reputation.text}
                          {result.reputation.warn ? tr(" — sites may distrust this IP") : ""}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
                    <CircleX size={16} className="mt-0.5 text-destructive" />
                    <p className="text-foreground">{result.error}</p>
                  </div>
                ))}
            </div>
          </FormRow>
        </>
      )}

      {s.proxyMode !== "none" && (
        <FormRow label={tr("Backup proxies")} hint={tr("Saved proxies tried in this order if the proxy above doesn’t answer when the profile opens.")}>
          <BackupProxiesPicker />
        </FormRow>
      )}
    </div>
  );
}
