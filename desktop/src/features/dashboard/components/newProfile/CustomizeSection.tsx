"use client";

import { useState } from "react";
import { FolderOpen, Plus, X } from "lucide-react";
import { DEFAULT_BROWSER_PREFS, useProfileStore, type BrowserPrefsForm } from "@/store/createNewProfileStore";
import { FormRow, Segmented, TextInput } from "./fields";
import { tr } from "@/i18n/t";

const COLORS = ["#e5000f", "#f97316", "#eab308", "#16a34a", "#0891b2", "#2563eb", "#7c3aed", "#db2777", "#52525b"];

const isWeb = (u: string) => {
  try {
    return ["http:", "https:"].includes(new URL(u).protocol);
  } catch {
    return false;
  }
};

/** New profile → Customize: bookmarks, startup, colour, downloads and a few browser settings */
export default function CustomizeSection() {
  const prefs = useProfileStore((s) => s.browserPrefs);
  const engine = useProfileStore((s) => s.engine);
  const setStore = useProfileStore((s) => s.set);
  const set = (patch: Partial<BrowserPrefsForm>) => setStore({ browserPrefs: { ...prefs, ...patch } });
  const [draft, setDraft] = useState({ name: "", url: "", folder: "" });
  // what is typed while it isn't a valid address yet (otherwise the saved value shows)
  const [homepageDraft, setHomepageDraft] = useState<string | null>(null);
  const homepageText = homepageDraft ?? prefs.homepage ?? "";

  const draftUrl = /^https?:\/\//i.test(draft.url.trim()) ? draft.url.trim() : draft.url.trim() ? `https://${draft.url.trim()}` : "";
  const addBookmark = () => {
    if (!isWeb(draftUrl)) return;
    set({ bookmarks: [...prefs.bookmarks, { name: draft.name.trim(), url: draftUrl, folder: draft.folder.trim() }] });
    setDraft({ name: "", url: "", folder: draft.folder });
  };

  const chooseFolder = async () => {
    const dir = await window.dicelogin?.app?.chooseFolder?.(tr("Download folder for this profile"));
    if (dir) set({ downloadDir: dir });
  };

  const changed = JSON.stringify(prefs) !== JSON.stringify(DEFAULT_BROWSER_PREFS);

  return (
    <div className="divide-y divide-border">
      <FormRow label={tr("Bookmarks")} hint={tr("On the bookmarks bar. DiceLogin keeps these up to date; bookmarks made in the browser stay too.")}>
        <div className="space-y-2">
          {prefs.bookmarks.length > 0 && (
            <ul className="divide-y divide-border rounded-md border border-border">
              {prefs.bookmarks.map((b, i) => (
                <li key={`${b.url}-${i}`} className="flex items-center gap-2 px-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">
                    {b.folder && <span className="mr-1.5 text-xs text-muted-foreground">{b.folder} /</span>}
                    <span className="text-foreground">{b.name || b.url}</span>
                    {b.name && <span className="ml-2 font-mono text-xs text-muted-foreground">{b.url}</span>}
                  </span>
                  <button
                    type="button"
                    aria-label={tr("Remove bookmark")}
                    onClick={() => set({ bookmarks: prefs.bookmarks.filter((_, j) => j !== i) })}
                    className="rounded p-1 text-muted-foreground hover:bg-accent hover:text-destructive"
                  >
                    <X size={14} />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr_0.8fr_auto]">
            <TextInput aria-label={tr("Bookmark name")} placeholder={tr("Name")} value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            <TextInput
              aria-label={tr("Bookmark address")}
              placeholder="example.com/page"
              value={draft.url}
              onChange={(e) => setDraft({ ...draft, url: e.target.value })}
              onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addBookmark())}
            />
            <TextInput aria-label={tr("Folder")} placeholder={tr("Folder (optional)")} value={draft.folder} onChange={(e) => setDraft({ ...draft, folder: e.target.value })} />
            <button
              type="button"
              onClick={addBookmark}
              disabled={!isWeb(draftUrl) || prefs.bookmarks.length >= 500}
              className="inline-flex h-9 items-center justify-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm font-medium hover:bg-accent disabled:opacity-50"
            >
              <Plus size={14} /> {tr("Add")}
            </button>
          </div>
        </div>
      </FormRow>

      <FormRow label={tr("When it opens")} hint={tr("“Continue” reopens the tabs from last time instead of the start pages.")}>
        <Segmented
          ariaLabel={tr("When it opens")}
          value={prefs.startup}
          onChange={(v) => set({ startup: v })}
          options={[
            { value: "pages", label: tr("Start pages") },
            { value: "continue", label: tr("Continue where I left off") },
          ]}
        />
      </FormRow>

      <FormRow
        label={tr("Home page")}
        hint={engine === "firefox" ? tr("The page the Home button opens.") : tr("DiceCore opens it as the first start page (Chrome keeps its Home button setting locked).")}
        htmlFor="homepage"
      >
        <TextInput
          id="homepage"
          placeholder="https://…"
          value={homepageText}
          onChange={(e) => {
            const v = e.target.value.trim();
            set({ homepage: v && isWeb(v) ? v : null });
            setHomepageDraft(v && !isWeb(v) ? e.target.value : null);
          }}
        />
        {homepageText.trim() && !isWeb(homepageText.trim()) && <p className="mt-1 text-xs text-destructive">{tr("Use a full address starting with https://")}</p>}
      </FormRow>

      <FormRow label={tr("Colour")} hint={tr("Colours the browser (DiceCore) and the start page, so you can tell profile windows apart.")}>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => set({ themeColor: null })}
            className={`h-7 rounded-md border px-2 text-xs ${prefs.themeColor ? "border-border text-muted-foreground" : "border-foreground text-foreground"}`}
          >
            {tr("None")}
          </button>
          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={tr("Colour {c}", { c })}
              onClick={() => set({ themeColor: c })}
              className={`size-7 rounded-full border-2 ${prefs.themeColor === c ? "border-foreground" : "border-transparent"}`}
              style={{ backgroundColor: c }}
            />
          ))}
          <input
            type="color"
            aria-label={tr("Other colour")}
            value={prefs.themeColor ?? "#e5000f"}
            onChange={(e) => set({ themeColor: e.target.value })}
            className="size-7 cursor-pointer rounded border border-border bg-transparent p-0"
          />
        </div>
      </FormRow>

      <FormRow label={tr("Downloads")} hint={tr("A folder for this profile's downloads (on each computer it opens on). Empty = the usual Downloads folder.")}>
        <div className="space-y-2">
          <div className="flex gap-2">
            <TextInput
              aria-label={tr("Download folder")}
              placeholder={tr("D:\\Downloads\\Shop 1  or  /Users/me/Downloads/Shop 1")}
              value={prefs.downloadDir ?? ""}
              onChange={(e) => set({ downloadDir: e.target.value.trim() || null })}
              className="font-mono text-xs"
            />
            {(
              <button type="button" onClick={chooseFolder} className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-md border border-border bg-card px-3 text-sm hover:bg-accent">
                <FolderOpen size={14} /> {tr("Choose")}
              </button>
            )}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-primary" checked={prefs.askWhereToSave} onChange={(e) => set({ askWhereToSave: e.target.checked })} />
            {tr("Ask where to save each file")}
          </label>
        </div>
      </FormRow>

      <FormRow label={tr("Third-party cookies")} hint={tr("Blocking them stops many trackers, but some sign-ins (embedded logins) may break.")}>
        <Segmented
          ariaLabel={tr("Third-party cookies")}
          value={prefs.thirdPartyCookies}
          onChange={(v) => set({ thirdPartyCookies: v })}
          options={[
            { value: "default", label: tr("Browser default") },
            { value: "block", label: tr("Block") },
          ]}
        />
      </FormRow>

      <FormRow label={tr("Notifications")} hint={tr("When a site asks to show notifications.")}>
        <Segmented
          ariaLabel={tr("Notifications")}
          value={prefs.notifications}
          onChange={(v) => set({ notifications: v })}
          options={[
            { value: "ask", label: tr("Ask") },
            { value: "allow", label: tr("Allow") },
            { value: "block", label: tr("Block") },
          ]}
        />
      </FormRow>

      <FormRow label={tr("Pop-ups")} hint={tr("Windows sites open by themselves.")}>
        <Segmented
          ariaLabel={tr("Pop-ups")}
          value={prefs.popups}
          onChange={(v) => set({ popups: v })}
          options={[
            { value: "block", label: tr("Block") },
            { value: "allow", label: tr("Allow") },
          ]}
        />
      </FormRow>

      <FormRow label={tr("Browser features")}>
        <div className="space-y-2 pt-1.5 text-sm">
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={prefs.savePasswords} onChange={(e) => set({ savePasswords: e.target.checked })} />
            {tr("Offer to save passwords")}
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="checkbox" className="size-4 accent-primary" checked={prefs.translate} onChange={(e) => set({ translate: e.target.checked })} />
            {tr("Offer to translate pages")}
          </label>
        </div>
      </FormRow>

      {changed && (
        <div className="py-3">
          <button
            type="button"
            onClick={() => {
              setStore({ browserPrefs: DEFAULT_BROWSER_PREFS });
              setHomepageDraft(null);
            }}
            className="text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {tr("Reset these settings")}
          </button>
        </div>
      )}
    </div>
  );
}
