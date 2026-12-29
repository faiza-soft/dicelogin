"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { CircleAlert, Cookie, FileUp, Loader2, Trash2 } from "lucide-react";
import api from "@/lib/api";
import { useProfileStore } from "@/store/createNewProfileStore";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { inputClass } from "./fields";
import { tr, trn } from "@/i18n/t";

type Preview = {
  count: number;
  sites: { site: string; count: number }[];
  errors: string[];
  cookies: unknown[];
};

const MAX_FILE = 850 * 1024;

/** Saved (normalize করা) cookie JSON থেকে site অনুযায়ী গণনা */
const summarize = (raw: string) => {
  try {
    const list = JSON.parse(raw) as { domain?: string }[];
    if (!Array.isArray(list)) return null;
    const by = new Map<string, number>();
    list.forEach((c) => {
      const site = String(c.domain ?? "").split(".").slice(-2).join(".");
      by.set(site, (by.get(site) ?? 0) + 1);
    });
    return { count: list.length, sites: [...by.entries()].sort((a, b) => b[1] - a[1]).map(([site]) => site) };
  } catch {
    return null;
  }
};

/** New profile → Accounts & pages: cookie import */
export default function CookiesField() {
  const cookie = useProfileStore((s) => s.cookie);
  const set = useProfileStore((s) => s.set);
  const [open, setOpen] = useState(false);
  const summary = useMemo(() => (cookie ? summarize(cookie) : null), [cookie]);

  return (
    <div className="space-y-2">
      {cookie ? (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/40 p-3">
          <Cookie size={16} className="text-muted-foreground" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-medium text-foreground">
              {summary ? trn(summary.count, "{n} cookie", "{n} cookies") : tr("Cookies saved")}
            </p>
            {summary && summary.sites.length > 0 && (
              <p className="truncate text-xs text-muted-foreground" title={summary.sites.join(", ")}>
                {summary.sites.slice(0, 4).join(", ")}
                {summary.sites.length > 4 ? tr(" +{value} more", { value: summary.sites.length - 4 }) : ""}
              </p>
            )}
          </div>
          <button type="button" onClick={() => setOpen(true)} className={cn(btn.secondary, "h-8 text-xs")}>
            {tr("Replace")}
          </button>
          <button
            type="button"
            onClick={() => set({ cookie: "" })}
            className="inline-flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 size={13} /> {tr("Remove")}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-dashed border-input px-3.5 text-sm font-medium text-muted-foreground hover:border-foreground/30 hover:text-foreground"
        >
          <Cookie size={15} /> {tr("Import cookies")}
        </button>
      )}
      <ImportCookiesDialog open={open} onOpenChange={setOpen} onApply={(json) => set({ cookie: json })} />
    </div>
  );
}

function ImportCookiesDialog({
  open,
  onOpenChange,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onApply: (normalizedJson: string) => void;
}) {
  const [text, setText] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [reading, setReading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!open) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setText("");
    setPreview(null);
  }, [open]);

  // backend-এর একই parser — লেখার সাথে সাথে কতগুলো পড়া গেল
  useEffect(() => {
    if (!text.trim()) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPreview(null);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setReading(true);
      try {
        const { data } = await api.post("/profiles/cookies/preview", { text });
        if (!cancelled) setPreview(data);
      } catch (err) {
        if (!cancelled) {
          setPreview({
            count: 0,
            sites: [],
            cookies: [],
            errors: [(err as AxiosError<{ message?: string }>).response?.data?.message || tr("Could not read the cookies.")],
          });
        }
      } finally {
        if (!cancelled) setReading(false);
      }
    }, 400);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [text]);

  const readFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > MAX_FILE) {
      toast.error(tr("That file is too large."));
      return;
    }
    setText(await file.text());
    if (fileRef.current) fileRef.current.value = "";
  };

  const apply = () => {
    if (!preview?.count) return;
    onApply(JSON.stringify(preview.cookies));
    toast.success(trn(preview.count, "{n} cookie ready — save the profile to keep them", "{n} cookies ready — save the profile to keep them"));
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          textRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle>{tr("Import cookies")}</DialogTitle>
          <DialogDescription>
            {tr("Paste cookies exported as JSON (for example from a cookie editor extension), base64 JSON or a Netscape cookies.txt file.")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <div className="flex justify-end">
            <button type="button" className={btn.secondary} onClick={() => fileRef.current?.click()}>
              <FileUp size={15} /> {tr("Choose file…")}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".json,.txt,application/json,text/plain"
              className="hidden"
              onChange={(e) => readFile(e.target.files?.[0])}
            />
          </div>
          <textarea
            ref={textRef}
            aria-label={tr("Cookies")}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={tr("[{\"domain\": \".example.com\", \"name\": \"session\", \"value\": \"…\", \"path\": \"/\", …}]")}
            spellCheck={false}
            rows={9}
            className={cn(inputClass, "custom-scrollbar h-auto resize-y py-2 font-mono text-xs leading-relaxed")}
          />

          {(preview || reading) && (
            <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
              {reading && !preview ? (
                <span className="inline-flex items-center gap-2 text-muted-foreground">
                  <Loader2 size={14} className="animate-spin" /> {tr("Reading…")}
                </span>
              ) : preview ? (
                <>
                  {preview.count > 0 && (
                    <p className="font-medium text-foreground">
                      {trn(preview.count, "{n} cookie for", "{n} cookies for")}{" "}
                      {preview.sites
                        .slice(0, 4)
                        .map((s) => s.site)
                        .join(", ")}
                      {preview.sites.length > 4 ? tr(" and {value} more sites", { value: preview.sites.length - 4 }) : ""}
                    </p>
                  )}
                  {preview.errors.length > 0 && (
                    <ul className="custom-scrollbar mt-1 max-h-24 space-y-1 overflow-y-auto">
                      {preview.errors.slice(0, 20).map((e, i) => (
                        <li key={i} className="flex gap-2 text-xs text-muted-foreground">
                          <CircleAlert size={13} className="mt-0.5 shrink-0 text-warning" />
                          {e}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              ) : null}
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {tr("Cookies are added once, the next time this profile opens. Sites you log into later keep their newer cookies.")}
          </p>
        </div>

        <DialogFooter>
          <button type="button" className={btn.ghost} onClick={() => onOpenChange(false)}>
            {tr("Cancel")}
          </button>
          <button type="button" className={btn.primary} onClick={apply} disabled={reading || !preview?.count}>
            {preview?.count ? trn(preview.count, "Use {n} cookie", "Use {n} cookies") : tr("Use cookies")}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
