"use client";

import { Plus, Trash2 } from "lucide-react";
import { useProfileStore } from "@/store/createNewProfileStore";
import { cn } from "@/lib/utils";
import { FormRow, TextInput, inputClass } from "./fields";
import CookiesField from "./CookiesField";
import { tr } from "@/i18n/t";

// নিজস্ব, বর্ণানুক্রমিক suggestion — যেকোনো domain লেখা যায়
const SITE_SUGGESTIONS = [
  "amazon.com",
  "discord.com",
  "ebay.com",
  "etsy.com",
  "facebook.com",
  "github.com",
  "google.com",
  "instagram.com",
  "linkedin.com",
  "outlook.com",
  "paypal.com",
  "pinterest.com",
  "reddit.com",
  "shopify.com",
  "tiktok.com",
  "x.com",
  "youtube.com",
];

export default function AccountsSection() {
  const accounts = useProfileStore((s) => s.accounts);
  const startUrls = useProfileStore((s) => s.startUrls);
  const set = useProfileStore((s) => s.set);
  const addAccount = useProfileStore((s) => s.addAccount);
  const updateAccount = useProfileStore((s) => s.updateAccount);
  const removeAccount = useProfileStore((s) => s.removeAccount);

  return (
    <div className="divide-y divide-border">
      <FormRow
        label={tr("Accounts")}
        hint={tr("Each site opens in a tab when the profile starts. Logins are stored with the profile — DiceLogin doesn't sign in for you.")}
      >
        <datalist id="site-suggestions">
          {SITE_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>

        {accounts.length > 0 && (
          <div className="mb-2 space-y-2">
            {accounts.map((a) => (
              <div key={a.id} className="rounded-lg border border-border p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  <TextInput
                    aria-label={tr("Website")}
                    list="site-suggestions"
                    value={a.site}
                    onChange={(e) => updateAccount(a.id, { site: e.target.value })}
                    placeholder={tr("Website, e.g. example.com")}
                    spellCheck={false}
                  />
                  <TextInput
                    aria-label={tr("Username or email")}
                    value={a.username}
                    onChange={(e) => updateAccount(a.id, { username: e.target.value })}
                    placeholder={tr("Username or email")}
                    autoComplete="off"
                  />
                  <TextInput
                    aria-label={tr("Password")}
                    type="password"
                    value={a.password}
                    onChange={(e) => updateAccount(a.id, { password: e.target.value })}
                    placeholder={tr("Password")}
                    autoComplete="new-password"
                  />
                  <div className="flex gap-2">
                    <TextInput
                      aria-label={tr("2FA secret")}
                      value={a.totp}
                      onChange={(e) => updateAccount(a.id, { totp: e.target.value.replace(/\s/g, "") })}
                      placeholder={tr("2FA secret (optional)")}
                      className="font-mono text-xs"
                      spellCheck={false}
                    />
                    <button
                      type="button"
                      onClick={() => removeAccount(a.id)}
                      aria-label={tr("Remove account")}
                      className="inline-flex size-9 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-accent hover:text-destructive"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={addAccount}
          className="inline-flex h-9 items-center gap-1.5 rounded-md border border-dashed border-input px-3.5 text-sm font-medium text-muted-foreground hover:border-foreground/30 hover:text-foreground"
        >
          <Plus size={15} /> {tr("Add account")}
        </button>
      </FormRow>

      <FormRow label={tr("Start pages")} hint={tr("One address per line. They open after the account sites.")} htmlFor="start-urls">
        <textarea
          id="start-urls"
          value={startUrls}
          onChange={(e) => set({ startUrls: e.target.value })}
          rows={3}
          spellCheck={false}
          placeholder={tr("example.com/dashboard\nhttps://mail.example.com")}
          className={cn(inputClass, "h-auto resize-y py-2 font-mono text-xs")}
        />
      </FormRow>

      <FormRow label={tr("Cookies")} hint={tr("Bring a logged-in session from another browser. Added once when the profile opens.")}>
        <CookiesField />
      </FormRow>
    </div>
  );
}
