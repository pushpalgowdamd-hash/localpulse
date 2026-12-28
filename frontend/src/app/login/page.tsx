"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";

function LoginRedirect() {
  const router = useRouter();
  const searchParams = useSearchParams();

  useEffect(() => {
    const qs = searchParams.toString();
    router.replace(qs ? `/auth?${qs}` : "/auth");
  }, [router, searchParams]);

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F8FAFC] flex items-center justify-center text-[12px] font-bold uppercase text-[#0F172A]">
      Redirecting to sign in...
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-72px)] bg-[#F8FAFC] flex items-center justify-center text-[12px] font-bold uppercase text-[#0F172A]">
          Loading...
        </div>
      }
    >
      <LoginRedirect />
    </Suspense>
  );
}
