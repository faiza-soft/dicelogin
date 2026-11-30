"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, FolderOpen, LogOut, RotateCcw, TriangleAlert } from "lucide-react";
import { logout } from "@/services/auth.service";
import { useAuth } from "@/provider/authProvider";
import PageHeader from "@/components/common/PageHeader";
import ThemeToggle from "@/components/theme/ThemeToggle";
import EngineIcon from "@/components/brand/EngineIcon";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";

function Section({ title, description, children }: { title: string; description: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg border border-border bg-card">
      <header className="border-b border-border px-5 py-4">
        <h2 className="text-base font-semibold text-foreground">{title}</h2>
        <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>
      </header>
      <div className="divide-y divide-border">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 px-5 py-4 sm:grid-cols-[220px_1fr] sm:gap-6">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const { user, setUser } = useAuth();
  const router = useRouter();
  const [info, setInfo] = useState<DiceLoginAppInfo | null>(null);
  const desktop = typeof window !== "undefined" ? window.dicelogin?.app : undefined;

  useEffect(() => {
    void window.dicelogin?.app?.info().then(setInfo);
  }, []);

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      setUser(null);
      router.replace("/auth");
    }
  };

  return (
    <div className="max-w-4xl space-y-4">
      <PageHeader title="Settings" description="Preferences for this computer and your account." />

      <Section title="Appearance" description="How DiceLogin looks.">
        <Row label="Theme" hint="System follows your Windows setting.">
          <ThemeToggle />
        </Row>
      </Section>

      <Section title="Browser" description="Where profile browsers run on this computer.">
        {!desktop ? (
          <Row label="Desktop app" hint="Browser settings are available in the DiceLogin desktop app.">
            <p className="text-sm text-muted-foreground">You are using DiceLogin in a web browser.</p>
          </Row>
        ) : (
          <>
            <Row label="Chrome" hint="DiceCore profiles open with this Chrome installation.">
              <div className="space-y-3">
                {info?.chromePath ? (
                  <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3">
                    <EngineIcon engine="chromium" size={18} className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <CircleCheck size={14} className="text-success" />
                        {info.chromeIsCustom ? "Chosen by you" : "Found automatically"}
                      </p>
                      <p className="break-all font-mono text-xs text-muted-foreground">{info.chromePath}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-md border border-destructive/30 bg-destructive/10 p-3 text-sm">
                    <TriangleAlert size={16} className="mt-0.5 text-destructive" />
                    <p className="text-foreground">Chrome was not found. Install Google Chrome or choose chrome.exe.</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button onClick={async () => setInfo(await desktop.chooseChrome())} className={btn.secondary}>
                    Choose chrome.exe…
                  </button>
                  {info?.chromeIsCustom && (
                    <button onClick={async () => setInfo(await desktop.resetChrome())} className={btn.ghost}>
                      <RotateCcw size={14} /> Use automatic
                    </button>
                  )}
                </div>
              </div>
            </Row>
            <Row label="Firefox" hint="DiceFox profiles open with this Firefox installation.">
              <div className="space-y-3">
                {info?.firefoxPath ? (
                  <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3">
                    <EngineIcon engine="firefox" size={18} className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <CircleCheck size={14} className="text-success" />
                        {info.firefoxIsCustom ? "Chosen by you" : "Found automatically"}
                      </p>
                      <p className="break-all font-mono text-xs text-muted-foreground">{info.firefoxPath}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3 text-sm">
                    <TriangleAlert size={16} className="mt-0.5 text-warning" />
                    <p className="text-foreground">
                      Firefox was not found. Install Mozilla Firefox to open DiceFox profiles, or choose firefox.exe.
                    </p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button onClick={async () => setInfo(await desktop.chooseFirefox())} className={btn.secondary}>
                    Choose firefox.exe…
                  </button>
                  {info?.firefoxIsCustom && (
                    <button onClick={async () => setInfo(await desktop.resetFirefox())} className={btn.ghost}>
                      <RotateCcw size={14} /> Use automatic
                    </button>
                  )}
                </div>
              </div>
            </Row>
            <Row label="Profile data" hint="Cookies, history and storage of every profile are kept here.">
              <p className="mb-2 break-all font-mono text-xs text-muted-foreground">{info?.profilesDir ?? "…"}</p>
              <button onClick={() => desktop.openProfilesFolder()} className={btn.secondary}>
                <FolderOpen size={15} /> Open folder
              </button>
            </Row>
          </>
        )}
      </Section>

      <Section title="Account" description="The account you are signed in with.">
        <Row label="Email">
          <p className="text-sm text-foreground">{user?.email}</p>
        </Row>
        <Row label="Role">
          <p className="text-sm capitalize text-foreground">{user?.role?.toLowerCase()}</p>
        </Row>
        <Row label="Sign out" hint="Your profiles stay saved.">
          <button
            onClick={handleLogout}
            className={cn(btn.secondary, "border-destructive/40 text-destructive hover:bg-destructive/10")}
          >
            <LogOut size={15} /> Log out
          </button>
        </Row>
      </Section>

      <p className="text-xs text-subtle-foreground">DiceLogin {info?.version ? `v${info.version}` : ""}</p>
    </div>
  );
}
