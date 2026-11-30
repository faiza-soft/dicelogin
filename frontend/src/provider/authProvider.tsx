"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { AxiosError } from "axios";
import { getMe } from "@/services/auth.service";

type User = {
  id: string;
  email: string;
  role: string;
};

type AuthContextType = {
  user: User | null;
  loading: boolean;
  /** Server-এ পৌঁছানো যায়নি (বন্ধ / internet নেই / 429) — logout নয় */
  unreachable: boolean;
  retry: () => void;
  setUser: (user: User | null) => void;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// Windows-এ বন্ধ port-এ connect করতেই ~২ সেকেন্ড লাগে, তাই চেষ্টা কম — মোট ~৮ সেকেন্ডে উত্তর
const RETRY_DELAYS = [700, 1500];
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [unreachable, setUnreachable] = useState(false);

  const check = useCallback(async () => {
    setLoading(true);
    setUnreachable(false);
    for (let attempt = 0; ; attempt++) {
      try {
        setUser(await getMe());
        break;
      } catch (err) {
        // শুধু 401 মানে সত্যিই login নেই; বাকি সব (server বন্ধ, 429, 5xx) — আবার চেষ্টা
        if ((err as AxiosError).response?.status === 401) {
          setUser(null);
          break;
        }
        if (attempt >= RETRY_DELAYS.length) {
          setUser(null);
          setUnreachable(true);
          break;
        }
        await wait(RETRY_DELAYS[attempt]);
      }
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void check();
  }, [check]);

  return (
    <AuthContext.Provider value={{ user, loading, unreachable, retry: check, setUser }}>{children}</AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error("useAuth must be used inside AuthProvider");
  return context;
};
