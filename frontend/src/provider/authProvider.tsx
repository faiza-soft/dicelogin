"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { api, setWorkspace } from "@/lib/api";
import type { PlatformRole } from "@/lib/roles";

export type SessionUser = { id: string; email: string; role: PlatformRole; twoFactorEnabled?: boolean; createdAt?: string };

type AuthState = {
  user: SessionUser | null;
  /** true until the first /auth/me answer */
  loading: boolean;
  reload: () => Promise<SessionUser | null>;
  logout: () => Promise<void>;
};

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    try {
      const { user } = await api<{ user: SessionUser }>("/auth/me", { noWorkspace: true });
      setUser(user);
      return user;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  const logout = useCallback(async () => {
    try {
      await api("/auth/logout", { method: "POST", noWorkspace: true });
    } catch {
      /* cookies are cleared anyway */
    }
    setWorkspace(null);
    setUser(null);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- first session check on load
    void reload();
  }, [reload]);

  return <AuthContext.Provider value={{ user, loading, reload, logout }}>{children}</AuthContext.Provider>;
}

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};
