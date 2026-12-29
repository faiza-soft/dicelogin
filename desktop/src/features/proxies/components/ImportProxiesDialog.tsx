"use client";

import { useEffect, useRef, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { CircleAlert, FileUp, Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { inputClass, Segmented } from "@/features/dashboard/components/newProfile/fields";
import { importProxies, type ImportResult, type ProxyProtocol } from "@/services/proxy.service";
import { cn } from "@/lib/utils";
import { tr } from "@/i18n/t";

const MAX_FILE = 800 * 1024;

const EXAMPLE = `203.0.113.10:8080
203.0.113.11:8080:user:pass
user:pass@203.0.113.12:3128
socks5://user:pass@proxy.example.com:1080`;

/** TXT / CSV থেকে অনেকগুলো proxy একসাথে */
export default function ImportProxiesDialog({
  open,
  onOpenChange,
  onImported,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImported: () => void;
}) {
  const [text, setText] = useState("");
  const [type, setType] = useState<ProxyProtocol>("http");
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [saving, setSaving] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText("");
    setPreview(null);
  }, [open]);

  // লিখতে লিখতে কতগুলো ঠিক আছে দেখানো (backend-এর একই parser — dryRun)
  useEffect(() => {
    if (!text.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setChecking(true);
      try {
        const r = await importProxies(text, type, true);
        if (!cancelled) setPreview(r);
      } catch {
        if (!cancelled) setPreview(null);
      } finally {
        if (!cancelled) setChecking(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [text, type]);

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE) {
      toast.error(tr("That file is too large. Split it into smaller files."));
      return;
    }
    setText(await file.text());
    if (fileRef.current) fileRef.current.value = "";
  };

  const submit = async () => {
    setSaving(true);
    try {
      const r = await importProxies(text, type);
      toast.success(r.imported === 1 ? tr("1 proxy imported") : tr("{imported} proxies imported", { imported: r.imported }));
      if (r.errors.length) toast(r.errors.length === 1 ? tr("1 line was skipped") : tr("{count} lines were skipped", { count: r.errors.length }), { icon: "⚠️" });
      onImported();
      onOpenChange(false);
    } catch (err) {
      toast.error((err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not import."));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !saving && onOpenChange(o)}>
      <DialogContent
        className="sm:max-w-xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          textRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{tr("Import proxies")}</DialogTitle>
          <DialogDescription>{tr("One proxy per line, or a CSV file: type,host,port,username,password,name.")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="text-sm font-medium text-foreground">{tr("Default protocol")}</span>
              <Segmented<ProxyProtocol>
                ariaLabel={tr("Default protocol")}
                value={type}
                onChange={setType}
                options={[
                  { value: "http", label: "HTTP" },
                  { value: "https", label: "HTTPS" },
                  { value: "socks5", label: "SOCKS5" },
                { value: "socks4", label: tr("SOCKS4") },
                { value: "ssh", label: "SSH" },
                ]}
              />
            </div>
            <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()}>
              <FileUp size={15} /> {tr("Choose file…")}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".txt,.csv,text/plain,text/csv"
              className="hidden"
              onChange={(e) => readFile(e.target.files?.[0])}
            />
          </div>

          <textarea
            ref={textRef}
            aria-label={tr("Proxy list")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={EXAMPLE}
            spellCheck={false}
            rows={9}
            className={cn(inputClass, "custom-scrollbar h-auto resize-y py-2 font-mono text-xs leading-relaxed")}
          />
          <p className="text-xs text-muted-foreground">
            {tr("Lines that start with")} <code className="font-mono">socks5://</code> {tr("or")}{" "}
            <code className="font-mono">http://</code> {tr("keep their own protocol.")}
          </p>

          {(preview || checking) && (
            <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
              {checking && !preview ? (
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <Loader2 size={14} className="animate-spin" /> {tr("Reading…")}
                </span>
              ) : preview ? (
                <>
                  <p className="font-medium text-foreground">
                    {tr("{valid} ready to import", { valid: preview.valid })}
                    {preview.errors.length > 0 && (
                      <span className="font-normal text-muted-foreground"> · {tr("{n} skipped", { n: preview.errors.length })}</span>
                    )}
                  </p>
                  {preview.errors.length > 0 && (
                    <ul className="custom-scrollbar mt-2 max-h-28 space-y-1 overflow-y-auto">
                      {preview.errors.slice(0, 50).map((e) => (
                        <li key={e.line} className="flex gap-2 text-xs">
                          <CircleAlert size={13} className="mt-0.5 shrink-0 text-warning" />
                          <span className="text-muted-foreground">
                            {tr("Line {line}:", { line: e.line })} <span className="font-mono text-foreground">{e.text}</span> — {e.reason}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : null}
            </div>
          )}
        </div>

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)} disabled={saving}>
            {tr("Cancel")}
          </button>
          <button
            type="button"
            className={btn.primary}
            onClick={submit}
            disabled={saving || checking || !preview?.valid}
          >
            {saving && <Loader2 size={15} className="animate-spin" />}
            {preview?.valid ? tr("Import {valid}", { valid: preview.valid }) : tr("Import")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
