"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setWorkspace } from "@/lib/api";
import type { WorkspaceRole } from "@/lib/roles";

export type WorkspaceRef = { ownerId: string; ownerEmail: string; role: WorkspaceRole };
export type Invitation = { id: string; role: WorkspaceRole; invitedAt: string; owner: { email: string } };

type TeamContext = {
  workspace: WorkspaceRef & { groupIds: string[] | null };
  workspaces: WorkspaceRef[];
  invitations: Invitation[];
};

type State = {
  ctx: TeamContext | null;
  loading: boolean;
  reload: () => Promise<void>;
  /** switch to another team (null = own account) */
  switchTo: (ownerId: string | null) => Promise<void>;
};

const Ctx = createContext<State | null>(null);

/** Which team the portal is showing, and the user's role in it (/api/team/context) */
export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const [ctx, setCtx] = useState<TeamContext | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const data = await api<TeamContext & { fallback?: boolean }>("/team/context");
      if (data.fallback) setWorkspace(null);
      setCtx(data);
    } catch {
      setCtx(null);
    } finally {
      setLoading(false);
    }
  }, []);

  const switchTo = useCallback(
    async (ownerId: string | null) => {
      setWorkspace(ownerId);
      setLoading(true);
      await reload();
    },
    [reload],
  );

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- load once on mount
    void reload();
  }, [reload]);

  return <Ctx.Provider value={{ ctx, loading, reload, switchTo }}>{children}</Ctx.Provider>;
}

export const useWorkspace = () => {
  const v = useContext(Ctx);
  if (!v) throw new Error("useWorkspace must be used inside <WorkspaceProvider>");
  return v;
};
