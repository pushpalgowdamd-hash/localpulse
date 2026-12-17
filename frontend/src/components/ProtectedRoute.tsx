"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useAuth } from "@/contexts/AuthContext";
import type { UserRole } from "@/lib/types";

export function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: UserRole[];
  children: ReactNode;
}) {
  const { user, isLoading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  const authorized = Boolean(user && allowedRoles.includes(user.role));

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      router.replace(`/login?error=forbidden&next=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, user, allowedRoles, router, pathname]);

  if (isLoading || !authorized) {
    return (
      <div className="min-h-[calc(100vh-62px)] flex items-center justify-center px-4">
        <div className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] px-6 py-4 text-[12px] uppercase tracking-[0.1em] text-[#A1A1AA]">
          Verifying access...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
