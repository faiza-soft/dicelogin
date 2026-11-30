import { Circle, Globe, Play, Search, Square } from "lucide-react";

// Drawn illustration of the desktop app's profile list (not a screenshot)
const rows = [
  { name: "Store — EU", group: "Marketplace", proxy: "de · socks5", engine: "DiceCore", open: true },
  { name: "Store — US", group: "Marketplace", proxy: "us · http", engine: "DiceCore", open: false },
  { name: "Brand A — social", group: "Client A", proxy: "uk · socks5", engine: "DiceFox", open: true },
  { name: "Brand B — ads", group: "Client B", proxy: "fr · http", engine: "DiceCore", open: false },
  { name: "Research", group: "Internal", proxy: "Direct", engine: "DiceFox", open: false },
];

export default function AppPreview() {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-2xl shadow-black/10">
      <div className="flex items-center gap-2 border-b border-border bg-muted/60 px-4 py-2.5">
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="size-2.5 rounded-full bg-border" />
        <span className="ml-3 text-xs font-medium text-muted-foreground">DiceLogin — Profiles</span>
      </div>
      <div className="flex">
        <div className="hidden w-40 shrink-0 space-y-1 border-r border-border p-3 sm:block">
          {["Profiles", "Groups", "Proxies", "Extensions", "Team", "Audit log"].map((item, i) => (
            <div
              key={item}
              className={
                i === 0
                  ? "rounded-md bg-primary-soft px-2.5 py-1.5 text-xs font-medium text-primary"
                  : "px-2.5 py-1.5 text-xs text-muted-foreground"
              }
            >
              {item}
            </div>
          ))}
        </div>
        <div className="min-w-0 flex-1 p-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 flex-1 items-center gap-2 rounded-md border border-border px-2.5 text-xs text-subtle-foreground">
              <Search size={13} /> Search profiles
            </div>
            <div className="flex h-8 items-center rounded-md bg-primary px-3 text-xs font-medium text-primary-foreground">
              New profile
            </div>
          </div>
          <div className="mt-3 overflow-hidden rounded-lg border border-border text-left">
            <div className="grid grid-cols-[1.6fr_1fr_1fr_auto] gap-3 bg-muted px-3 py-2 text-[11px] font-medium text-muted-foreground">
              <span>Name</span>
              <span className="hidden sm:block">Group</span>
              <span>Proxy</span>
              <span className="w-14 text-right">Action</span>
            </div>
            {rows.map((r) => (
              <div
                key={r.name}
                className="grid grid-cols-[1.6fr_1fr_1fr_auto] items-center gap-3 border-t border-border px-3 py-2.5 text-xs"
              >
                <span className="flex min-w-0 items-center gap-2">
                  <Circle size={8} className={r.open ? "fill-success text-success" : "fill-border text-border"} />
                  <span className="truncate font-medium text-foreground">{r.name}</span>
                  <span className="hidden rounded-sm bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground lg:inline">{r.engine}</span>
                </span>
                <span className="hidden truncate text-muted-foreground sm:block">{r.group}</span>
                <span className="flex items-center gap-1.5 truncate text-muted-foreground">
                  <Globe size={11} /> {r.proxy}
                </span>
                <span className="flex w-14 justify-end">
                  {r.open ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[10px] font-medium text-foreground">
                      <Square size={9} /> Stop
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-1 text-[10px] font-medium text-primary-foreground">
                      <Play size={9} /> Open
                    </span>
                  )}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
