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
      router.replace(`/auth?next=${encodeURIComponent(pathname)}`);
      return;
    }
    if (!allowedRoles.includes(user.role)) {
      router.replace(`/auth?error=forbidden&next=${encodeURIComponent(pathname)}`);
    }
  }, [isLoading, user, allowedRoles, router, pathname]);

  if (isLoading || !authorized) {
    return (
      <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] flex items-center justify-center px-4">
        <div className="lp-panel rounded-xl px-6 py-4 text-[12px] font-bold uppercase tracking-[0.08em] text-[#18132B]">
          Verifying access...
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
