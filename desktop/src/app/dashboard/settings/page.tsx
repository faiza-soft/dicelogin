"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { CircleCheck, FolderInput, FolderOpen, Loader2, LogOut, RotateCcw, TriangleAlert } from "lucide-react";
import toast from "react-hot-toast";
import api from "@/lib/api";
import { logout } from "@/services/auth.service";
import { useAuth } from "@/provider/authProvider";
import PageHeader from "@/components/common/PageHeader";
import ThemeToggle from "@/components/theme/ThemeToggle";
import EngineIcon from "@/components/brand/EngineIcon";
import DevicesSection from "@/features/settings/DevicesSection";
import UpdatesRow from "@/features/update/UpdatesRow";
import LocalApiSection from "@/features/localApi/LocalApiSection";
import CacheSection from "@/features/settings/CacheSection";
import EnginesSection from "@/features/settings/EnginesSection";
import InterfaceSize from "@/features/settings/InterfaceSize";
import LanguagePicker from "@/features/settings/LanguagePicker";
import ErrorReportsToggle from "@/features/settings/ErrorReportsToggle";
import RemoteControlToggle from "@/features/settings/RemoteControlToggle";
import WorkerToggle from "@/features/automation/WorkerToggle";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { SITE_URL } from "@/constants/data";
import { tr, trn } from "@/i18n/t";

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

  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<DiceLoginImportResult | null>(null);
  const [profileNames, setProfileNames] = useState<Record<string, string>>({});

  const importBrowserData = async () => {
    if (!desktop) return;
    setImporting(true);
    setImportResult(null);
    try {
      const { data } = await api.get("/profiles");
      const list: { id: string; name: string }[] = data.profiles ?? [];
      setProfileNames(Object.fromEntries(list.map((p) => [p.id, p.name || tr("Untitled profile")])));
      const result = await desktop.importBrowserData(list.map((p) => p.id));
      if (result && !("canceled" in result)) setImportResult(result);
      if (result && "copied" in result && result.copied.length) {
        toast.success(trn(result.copied.length, "Browser data imported for {n} profile", "Browser data imported for {n} profiles"));
      }
    } catch {
      toast.error(tr("Could not import browser data."));
    } finally {
      setImporting(false);
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
    } finally {
      setUser(null);
      router.replace("/auth");
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader title={tr("Settings")} description={tr("Preferences for this computer and your account.")} />

      <Section title={tr("Appearance")} description={tr("How DiceLogin looks.")}>
        <Row label={tr("Theme")} hint={tr("System follows your computer's setting.")}>
          <ThemeToggle />
        </Row>
        <Row label={tr("Language")} hint={tr("The app reloads in the language you choose.")}>
          <LanguagePicker />
        </Row>
        <Row label={tr("Interface size")} hint={tr("Bigger on large or 4K screens, smaller to fit more. Ctrl + and Ctrl − change it too; Ctrl 0 goes back to 100%.")}>
          <InterfaceSize />
        </Row>
      </Section>

      <Section title={tr("Browser")} description={tr("Where profile browsers run on this computer.")}>
        {!desktop ? (
          <Row label={tr("Desktop app")} hint={tr("Browser settings are available in the DiceLogin desktop app.")}>
            <p className="text-sm text-muted-foreground">{tr("You are using DiceLogin in a web browser.")}</p>
          </Row>
        ) : (
          <>
            <Row label={tr("Installed Chrome")} hint={tr("Optional — used only if you turn on “Use the Chrome and Firefox installed on this computer” below, or choose one here.")}>
              <div className="space-y-3">
                {info?.chromePath ? (
                  <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3">
                    <EngineIcon engine="chromium" size={18} className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <CircleCheck size={14} className="text-success" />
                        {info.chromeIsCustom ? tr("Chosen by you — DiceCore profiles open with it") : tr("Found on this computer — used only if turned on below")}
                      </p>
                      <p className="break-all font-mono text-xs text-muted-foreground">{info.chromePath}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3 text-sm">
                    <CircleCheck size={16} className="mt-0.5 text-success" />
                    <p className="text-foreground">{tr("Not needed — DiceCore profiles use DiceLogin’s own DiceCore engine.")}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button onClick={async () => setInfo(await desktop.chooseChrome())} className={btn.secondary}>
                    {tr("Choose Chrome…")}
                  </button>
                  {info?.chromeIsCustom && (
                    <button onClick={async () => setInfo(await desktop.resetChrome())} className={btn.ghost}>
                      <RotateCcw size={14} /> {tr("Use automatic")}
                    </button>
                  )}
                </div>
              </div>
            </Row>
            <Row label={tr("Installed Firefox")} hint={tr("Optional — used only if you turn on “Use the Chrome and Firefox installed on this computer” below, or choose one here.")}>
              <div className="space-y-3">
                {info?.firefoxPath ? (
                  <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3">
                    <EngineIcon engine="firefox" size={18} className="mt-0.5" />
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-sm font-medium text-foreground">
                        <CircleCheck size={14} className="text-success" />
                        {info.firefoxIsCustom ? tr("Chosen by you — DiceFox profiles open with it") : tr("Found on this computer — used only if turned on below")}
                      </p>
                      <p className="break-all font-mono text-xs text-muted-foreground">{info.firefoxPath}</p>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-start gap-2.5 rounded-md border border-border bg-muted/40 p-3 text-sm">
                    <CircleCheck size={16} className="mt-0.5 text-success" />
                    <p className="text-foreground">{tr("Not needed — DiceFox profiles use DiceLogin’s own DiceFox engine.")}</p>
                  </div>
                )}
                <div className="flex flex-wrap gap-2">
                  <button onClick={async () => setInfo(await desktop.chooseFirefox())} className={btn.secondary}>
                    {tr("Choose Firefox…")}
                  </button>
                  {info?.firefoxIsCustom && (
                    <button onClick={async () => setInfo(await desktop.resetFirefox())} className={btn.ghost}>
                      <RotateCcw size={14} /> {tr("Use automatic")}
                    </button>
                  )}
                </div>
              </div>
            </Row>
            <Row label={tr("Profile data")} hint={tr("Cookies, history and storage of every profile are kept here.")}>
              <p className="mb-2 break-all font-mono text-xs text-muted-foreground">{info?.profilesDir ?? "…"}</p>
              <button onClick={() => desktop.openProfilesFolder()} className={btn.secondary}>
                <FolderOpen size={15} /> {tr("Open folder")}
              </button>
            </Row>
            <Row label={tr("Cache")} hint={tr("Copies of pages and pictures that sites download again when needed. Cookies, sign-ins and history stay. Each profile keeps about 100 MB of them at most.")}>
              <CacheSection />
            </Row>
            <Row
              label={tr("Import browser data")}
              hint={tr("Profiles opened before the desktop app kept their logins in a server folder (browser_profiles). Copy them here — the originals stay untouched.")}
            >
              <button onClick={importBrowserData} disabled={importing} className={btn.secondary}>
                {importing ? <Loader2 size={15} className="animate-spin" /> : <FolderInput size={15} />}
                {importing ? tr("Copying…") : tr("Choose folder…")}
              </button>
              {importResult && "error" in importResult && (
                <p className="mt-3 flex items-start gap-2 text-sm text-foreground">
                  <TriangleAlert size={15} className="mt-0.5 shrink-0 text-warning" />
                  {importResult.error}
                </p>
              )}
              {importResult && "copied" in importResult && (
                <ul className="mt-3 space-y-1.5 text-sm">
                  {importResult.copied.map((c) => (
                    <li key={c.id} className="flex items-center gap-2 text-foreground">
                      <CircleCheck size={14} className="shrink-0 text-success" />
                      {profileNames[c.id] ?? c.id} <span className="text-xs text-muted-foreground">{tr("· {mb} MB", { mb: c.mb })}</span>
                    </li>
                  ))}
                  {importResult.skipped.map((s) => (
                    <li key={s.id} className="flex items-start gap-2 text-muted-foreground">
                      <TriangleAlert size={14} className="mt-0.5 shrink-0 text-warning" />
                      <span>
                        <span className="text-foreground">{profileNames[s.id] ?? s.id}</span> — {s.reason}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </Row>
          </>
        )}
      </Section>

      <Section title={tr("Browser engines")} description={tr("DiceCore and DiceFox — DiceLogin downloads them and keeps them up to date.")}>
        <div className="px-5 py-4">
          <EnginesSection />
        </div>
      </Section>

      <Section title={tr("Account")} description={tr("The account you are signed in with.")}>
        <Row label={tr("Email")}>
          <p className="text-sm text-foreground">{user?.email}</p>
        </Row>
        <Row label={tr("Role")}>
          <p className="text-sm capitalize text-foreground">{user?.role?.toLowerCase()}</p>
        </Row>
        <Row label={tr("Signed-in devices")} hint={tr("Computers and browsers where your account is signed in.")}>
          <DevicesSection />
        </Row>
        <Row label={tr("Sign out")} hint={tr("Your profiles stay saved.")}>
          <button
            onClick={handleLogout}
            className={cn(btn.secondary, "border-destructive/40 text-destructive hover:bg-destructive/10")}
          >
            <LogOut size={15} /> {tr("Log out")}
          </button>
        </Row>
      </Section>

      <Section title={tr("Automation")} description={tr("Control profiles from your own scripts (Puppeteer, Playwright, Selenium).")}>
        <Row label={tr("Local API")} hint={tr("A small API on this computer. Off until you turn it on.")}>
          <LocalApiSection />
        </Row>
        <Row label={tr("Remote control")} hint={tr("Open and close profiles here from the DiceLogin cloud API.")}>
          <RemoteControlToggle />
        </Row>
        <Row label={tr("Tasks")} hint={tr("Runs, schedules and API tasks run on computers where this is on, while DiceLogin is open.")}>
          <WorkerToggle />
        </Row>
      </Section>

      <Section title={tr("About")} description={tr("Version and updates.")}>
        <Row label={tr("Updates")} hint={tr("New versions download in the background and install when you restart.")}>
          <UpdatesRow />
        </Row>
        <Row
          label={tr("Error reports")}
          hint={tr("When a profile fails to open or part of the app stops, send the error message and the app and system versions. No profile data, cookies or page addresses.")}
        >
          <ErrorReportsToggle />
        </Row>
        <Row label={tr("Open-source software")} hint={tr("DiceFox's stealth engine is Camoucat, under the Mozilla Public License 2.0. DiceLogin uses other open-source software too.")}>
          <a href={`${SITE_URL}/open-source`} target="_blank" rel="noopener noreferrer" className="text-sm text-primary hover:underline">
            {tr("Licences and source code")}
          </a>
        </Row>
      </Section>
    </div>
  );
}
