"use client";

import { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { Check, Copy, Eye, EyeOff, KeyRound, Loader2, TriangleAlert } from "lucide-react";
import { btn } from "@/components/common/buttons";
import { cn } from "@/lib/utils";
import { TextInput } from "@/features/dashboard/components/newProfile/fields";

/** Settings → Local API (desktop app) */
export default function LocalApiSection() {
  const bridge = typeof window !== "undefined" ? window.dicelogin?.localApi : undefined;
  const [info, setInfo] = useState<DiceLoginLocalApiInfo | null>(null);
  const [port, setPort] = useState("");
  const [showKey, setShowKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    void window.dicelogin?.localApi?.get().then((i) => {
      setInfo(i);
      if (i) setPort(String(i.port));
    });
  }, []);

  if (!bridge) return <p className="text-sm text-muted-foreground">The Local API is available in the desktop app.</p>;
  if (!info) return <Loader2 size={16} className="animate-spin text-muted-foreground" />;

  const update = async (patch: { enabled?: boolean; port?: number }) => {
    setBusy(true);
    try {
      const next = await bridge.set(patch);
      if (next) {
        setInfo(next);
        setPort(String(next.port));
        if (next.error) toast.error(next.error);
      }
    } finally {
      setBusy(false);
    }
  };

  const copy = async (text: string, what: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied((c) => (c === what ? null : c)), 1200);
  };

  const base = `http://127.0.0.1:${info.port}`;
  const portValid = /^\d{4,5}$/.test(port) && Number(port) >= 1024 && Number(port) <= 65535;
  const example = `// npm i puppeteer-core
import puppeteer from "puppeteer-core";

const api = "${base}/api/v1";
const headers = { "Content-Type": "application/json", Authorization: "Bearer <API key>" };

const res = await fetch(\`\${api}/browser/start\`, { method: "POST", headers, body: JSON.stringify({ profile_id: "<profile id>" }) });
const { data } = await res.json();

const browser = await puppeteer.connect({ browserWSEndpoint: data.ws_endpoint, defaultViewport: null });
const page = await browser.newPage();
await page.goto("https://example.com");

await browser.disconnect();
await fetch(\`\${api}/browser/stop\`, { method: "POST", headers, body: JSON.stringify({ profile_id: "<profile id>" }) });`;

  const mcpUrl = `${base}/mcp`;
  const mcpSnippets = [
    { id: "mcp-claude-code", label: "Claude Code", text: `claude mcp add --transport http dicelogin ${mcpUrl} --header "Authorization: Bearer ${info.key}"` },
    {
      id: "mcp-url",
      label: "Cursor, VS Code and others that take a URL (mcp.json)",
      text: JSON.stringify({ mcpServers: { dicelogin: { url: mcpUrl, headers: { Authorization: `Bearer ${info.key}` } } } }, null, 2),
    },
    {
      id: "mcp-remote",
      label: "Claude Desktop and others that start a program",
      text: JSON.stringify(
        { mcpServers: { dicelogin: { command: "npx", args: ["-y", "mcp-remote", mcpUrl, "--header", `Authorization: Bearer ${info.key}`] } } },
        null,
        2,
      ),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={info.enabled}
          aria-label="Local API"
          disabled={busy}
          onClick={() => update({ enabled: !info.enabled })}
          className={cn(
            "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:opacity-60",
            info.enabled ? "bg-primary" : "bg-muted-foreground/30",
          )}
        >
          <span className={cn("inline-block size-5 rounded-full bg-white shadow transition-transform", info.enabled ? "translate-x-5" : "translate-x-0.5")} />
        </button>
        <span className="text-sm text-foreground">
          {info.enabled ? (
            info.running ? (
              <>
                Running on <span className="font-mono">{base}</span>
              </>
            ) : (
              "Not running"
            )
          ) : (
            "Off"
          )}
        </span>
      </div>

      {info.error && (
        <p className="flex items-start gap-2 text-sm text-foreground">
          <TriangleAlert size={15} className="mt-0.5 shrink-0 text-warning" /> {info.error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[160px_1fr]">
        <div className="space-y-1.5">
          <label htmlFor="local-api-port" className="text-sm font-medium text-foreground">
            Port
          </label>
          <div className="flex gap-2">
            <TextInput
              id="local-api-port"
              inputMode="numeric"
              value={port}
              onChange={(e) => setPort(e.target.value.replace(/\D/g, "").slice(0, 5))}
              className="font-mono"
            />
            {String(info.port) !== port && (
              <button disabled={!portValid || busy} onClick={() => update({ port: Number(port) })} className={btn.secondary}>
                Save
              </button>
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-1.5">
          <p className="text-sm font-medium text-foreground">API key</p>
          <div className="flex flex-wrap gap-2">
            <code className="flex h-9 min-w-0 flex-1 items-center truncate rounded-md border border-input bg-muted/40 px-3 font-mono text-xs text-foreground">
              {showKey ? info.key : "•".repeat(24)}
            </code>
            <button onClick={() => setShowKey((v) => !v)} className={btn.icon} title={showKey ? "Hide" : "Show"} aria-label={showKey ? "Hide key" : "Show key"}>
              {showKey ? <EyeOff size={15} /> : <Eye size={15} />}
            </button>
            <button onClick={() => copy(info.key, "key")} className={btn.icon} title="Copy" aria-label="Copy key">
              {copied === "key" ? <Check size={15} className="text-success" /> : <Copy size={15} />}
            </button>
            <button
              onClick={async () => {
                const next = await bridge.regenerateKey();
                if (next) {
                  setInfo(next);
                  toast.success("New key created — scripts using the old key stop working");
                }
              }}
              className={btn.secondary}
            >
              <KeyRound size={14} /> New key
            </button>
          </div>
          <p className="text-xs text-muted-foreground">
            Send it as <span className="font-mono">Authorization: Bearer &lt;key&gt;</span>. Only programs on this computer can reach the API.
          </p>
        </div>
      </div>

      <details className="rounded-md border border-border">
        <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-foreground">AI agents (MCP)</summary>
        <div className="space-y-3 border-t border-border p-3 text-sm">
          <p className="text-xs text-muted-foreground">
            Let an AI agent (Claude, Cursor, VS Code …) find, open and browse with your profiles: open a page, read it, click, type and take a
            screenshot. It has the same access as the Local API. The key is filled in below, so keep these private.
          </p>
          {mcpSnippets.map((s) => (
            <div key={s.id} className="space-y-1">
              <p className="text-xs font-medium text-foreground">{s.label}</p>
              <div className="relative">
                <pre className="custom-scrollbar overflow-x-auto rounded-md bg-muted/60 p-3 pr-12 font-mono text-xs leading-relaxed text-foreground">
                  {showKey ? s.text : s.text.split(info.key).join("<API key>")}
                </pre>
                <button onClick={() => copy(s.text, s.id)} className={cn(btn.icon, "absolute right-2 top-2 size-8")} title="Copy" aria-label={`Copy ${s.label}`}>
                  {copied === s.id ? <Check size={14} className="text-success" /> : <Copy size={14} />}
                </button>
              </div>
            </div>
          ))}
        </div>
      </details>

      <details className="rounded-md border border-border">
        <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-foreground">Endpoints and example</summary>
        <div className="space-y-3 border-t border-border p-3 text-sm">
          <ul className="space-y-1 font-mono text-xs text-foreground">
            <li>GET  /api/v1/status</li>
            <li>GET  /api/v1/profiles?group=&amp;q=</li>
            <li>POST /api/v1/browser/start {"{"} &quot;profile_id&quot;, &quot;force&quot;? {"}"} → ws_endpoint</li>
            <li>POST /api/v1/browser/stop {"{"} &quot;profile_id&quot; {"}"}</li>
            <li>GET  /api/v1/browser/status?profile_id=</li>
            <li>POST /mcp (Model Context Protocol, for AI agents)</li>
          </ul>
          <p className="text-xs text-muted-foreground">
            Works in the team selected in the app, with your permissions. DiceCore (Chrome) profiles only for now.
          </p>
          <div className="relative">
            <pre className="custom-scrollbar overflow-x-auto rounded-md bg-muted/60 p-3 font-mono text-xs leading-relaxed text-foreground">{example}</pre>
            <button onClick={() => copy(example, "example")} className={cn(btn.icon, "absolute right-2 top-2 size-8")} title="Copy" aria-label="Copy example">
              {copied === "example" ? <Check size={14} className="text-success" /> : <Copy size={14} />}
            </button>
          </div>
        </div>
      </details>
    </div>
  );
}
