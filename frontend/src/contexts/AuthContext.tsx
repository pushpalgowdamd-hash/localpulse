"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import {
  clearStoredToken,
  getStoredToken,
  getStoredUser,
  setStoredToken,
  setStoredUser,
} from "@/lib/auth";
import { getSupabaseClient } from "@/lib/supabase";
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  exchangeSupabaseSession: (
    supabaseAccessToken: string,
    requestedRole?: "customer" | "vendor",
    name?: string
  ) => Promise<User>;
  setSession: (token: string, user: User) => void;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const queryClient = useQueryClient();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    const storedToken = getStoredToken();
    const storedUser = getStoredUser();

    if (!storedToken) {
      setIsLoading(false);
      return;
    }

    setToken(storedToken);
    if (storedUser) {
      setUser(storedUser);
    }

    api
      .getMe()
      .then((freshUser) => {
        if (!cancelled) {
          setUser(freshUser);
          setStoredUser(freshUser);
        }
      })
      .catch(() => {
        if (!cancelled) {
          clearStoredToken();
          setToken(null);
          setUser(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const exchangeSupabaseSession = useCallback(
    async (
      supabaseAccessToken: string,
      requestedRole?: "customer" | "vendor",
      name?: string
    ): Promise<User> => {
      const res = await api.exchangeSupabaseToken({
        access_token: supabaseAccessToken,
        requested_role: requestedRole,
        name,
      });
      setStoredToken(res.access_token);
      setStoredUser(res.user);
      setToken(res.access_token);
      setUser(res.user);
      queryClient.clear();
      return res.user;
    },
    [queryClient]
  );

  const setSession = useCallback(
    (nextToken: string, nextUser: User) => {
      setStoredToken(nextToken);
      setStoredUser(nextUser);
      setToken(nextToken);
      setUser(nextUser);
      queryClient.clear();
    },
    [queryClient]
  );

  const signOut = useCallback(async () => {
    try {
      const supa = getSupabaseClient();
      if (supa) await supa.auth.signOut();
    } catch {
      // ignore supabase sign-out errors when clearing local session
    }
    clearStoredToken();
    setToken(null);
    setUser(null);
    queryClient.clear();
    router.push("/");
  }, [queryClient, router]);

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        exchangeSupabaseSession,
        setSession,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return ctx;
}
