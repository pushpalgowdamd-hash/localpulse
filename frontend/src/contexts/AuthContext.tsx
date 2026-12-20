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
import type { User } from "@/lib/types";

interface AuthContextValue {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  signIn: (phone: string, otp: string, role?: User["role"]) => Promise<User>;
  signUp: (payload: { name: string; phone: string; otp: string; role: "customer" | "vendor" }) => Promise<User>;
  setSession: (token: string, user: User) => void;
  signOut: () => void;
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

  const signIn = useCallback(
    async (phone: string, otp: string, role?: User["role"]): Promise<User> => {
      const res = await api.login(phone, otp, role);
      setStoredToken(res.access_token);
      setStoredUser(res.user);
      setToken(res.access_token);
      setUser(res.user);
      queryClient.clear();
      return res.user;
    },
    [queryClient]
  );

  const signUp = useCallback(
    async (payload: { name: string; phone: string; otp: string; role: "customer" | "vendor" }): Promise<User> => {
      const res = await api.signup(payload);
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

  const signOut = useCallback(() => {
    clearStoredToken();
    setToken(null);
    setUser(null);
    queryClient.clear();
    router.push("/");
  }, [queryClient, router]);

  return (
    <AuthContext.Provider value={{ user, token, isLoading, signIn, signUp, setSession, signOut }}>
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
