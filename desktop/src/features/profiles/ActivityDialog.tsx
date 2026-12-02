"use client";

import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import { CircleCheck, CircleStop, CircleX, Loader2, Network } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import api from "@/lib/api";

type Item = {
  id: string;
  source: string;
  result: "opened" | "closed" | "failed" | "ip_changed";
  error: string | null;
  durationMs: number | null;
  headless: boolean;
  deviceName: string;
  userEmail: string;
  createdAt: string;
};

const SOURCE: Record<string, string> = {
  app: "DiceLogin",
  "local-api": "Local API",
  "cloud-api": "Cloud API",
  remote: "Remote",
  schedule: "Schedule",
};

const duration = (ms: number) => {
  const m = Math.round(ms / 60_000);
  return m < 1 ? "under a minute" : m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};

/** Profile → Activity: the last 100 opens, closes and failed opens, from every computer */
export default function ActivityDialog({ profile, onClose }: { profile: { id: string; name: string }; onClose: () => void }) {
  const [items, setItems] = useState<Item[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get(`/profiles/${profile.id}/activity`)
      .then(({ data }) => setItems(data.items))
      .catch((err: AxiosError<{ message?: string }>) => setError(err.response?.data?.message || "Could not load the activity."));
  }, [profile.id]);

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Activity</DialogTitle>
          <DialogDescription>When {profile.name || "this profile"} was opened and closed, on which computer and by whom.</DialogDescription>
        </DialogHeader>
        <div className="custom-scrollbar max-h-[60vh] overflow-y-auto">
          {error ? (
            <p className="text-sm text-destructive">{error}</p>
          ) : !items ? (
            <Loader2 size={18} className="mx-auto my-8 animate-spin text-muted-foreground" />
          ) : !items.length ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Nothing yet.</p>
          ) : (
            <ul className="divide-y divide-border">
              {items.map((i) => (
                <li key={i.id} className="flex items-start gap-3 py-2.5 text-sm">
                  {i.result === "opened" ? (
                    <CircleCheck size={15} className="mt-0.5 shrink-0 text-success" />
                  ) : i.result === "closed" ? (
                    <CircleStop size={15} className="mt-0.5 shrink-0 text-muted-foreground" />
                  ) : i.result === "ip_changed" ? (
                    <Network size={15} className="mt-0.5 shrink-0 text-warning" />
                  ) : (
                    <CircleX size={15} className="mt-0.5 shrink-0 text-destructive" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="text-foreground">
                      {i.result === "opened"
                        ? `Opened${i.headless ? " (headless)" : ""}`
                        : i.result === "closed"
                          ? `Closed${i.durationMs != null ? ` after ${duration(i.durationMs)}` : ""}`
                          : i.result === "ip_changed"
                            ? "Proxy IP changed"
                            : "Didn't open"}
                      <span className="ml-1.5 text-xs text-muted-foreground">via {SOURCE[i.source] ?? i.source}</span>
                    </p>
                    {i.error && <p className="mt-0.5 break-words text-xs text-muted-foreground">{i.error}</p>}
                    <p className="mt-0.5 text-xs text-subtle-foreground">
                      {new Date(i.createdAt).toLocaleString()}
                      {i.deviceName ? ` · ${i.deviceName}` : ""}
                      {i.userEmail ? ` · ${i.userEmail}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
