"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { AuthProvider } from "@/contexts/AuthContext";

const RENDER_WAKE_URL = "https://localpulse-i5ui.onrender.com/api/v1/health/db";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 2 * 60 * 1000, // 2 minutes — prevents slow skeleton flicker between pages
            gcTime: 10 * 60 * 1000, // 10 minutes — keep cached inventory in memory across navigation
            refetchOnWindowFocus: false,
            retry: 1,
          },
        },
      })
  );

  // Silent lightweight wake-up ping so Render spins up immediately on app mount
  useEffect(() => {
    const controller = new AbortController();
    fetch(RENDER_WAKE_URL, {
      method: "GET",
      mode: "cors",
      cache: "no-store",
      signal: controller.signal,
    }).catch(() => {
      // Ignore silent wake-up errors (Render cold start or auth-protected health endpoint)
    });
    return () => controller.abort();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>{children}</AuthProvider>
    </QueryClientProvider>
  );
}
