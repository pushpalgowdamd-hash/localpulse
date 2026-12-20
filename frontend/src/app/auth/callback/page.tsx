"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { getSupabaseClient } from "@/lib/supabase";

function CallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { exchangeSupabaseSession } = useAuth();
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    const finalize = async () => {
      const supabase = getSupabaseClient();
      if (!supabase) {
        if (active) setErrorMsg("Supabase Auth is not configured.");
        return;
      }

      const code = searchParams.get("code");
      if (code) {
        const { error: codeErr } = await supabase.auth.exchangeCodeForSession(code);
        if (codeErr && active) {
          setErrorMsg(codeErr.message || "Could not complete OAuth sign-in.");
          return;
        }
      }

      const { data, error } = await supabase.auth.getSession();
      if (error || !data.session?.access_token) {
        if (active) {
          setErrorMsg(error?.message || "No verified session returned. Please try signing in again.");
        }
        return;
      }

      let storedRole: string | null = null;
      let storedNext: string | null = null;
      try {
        storedRole = window.sessionStorage.getItem("lp_oauth_role");
        storedNext = window.sessionStorage.getItem("lp_oauth_next");
        window.sessionStorage.removeItem("lp_oauth_role");
        window.sessionStorage.removeItem("lp_oauth_next");
      } catch {
        // ignore storage errors
      }

      const rawRole = searchParams.get("role") || storedRole || data.session.user.user_metadata?.requested_role;
      const requestedRole = rawRole === "vendor" ? "vendor" : "customer";
      const nextPath = searchParams.get("next") || storedNext;

      try {
        const synced = await exchangeSupabaseSession(
          data.session.access_token,
          requestedRole
        );
        if (!active) return;

        if (synced.role === "admin") {
          router.replace("/admin");
        } else if (synced.role === "vendor") {
          if (!synced.shop_id) {
            router.replace("/vendor/register");
          } else {
            router.replace(
              nextPath && (nextPath.startsWith("/vendor") || nextPath.startsWith("/analytics"))
                ? nextPath
                : "/vendor"
            );
          }
        } else {
          router.replace(nextPath && nextPath.startsWith("/shop") ? nextPath : "/");
        }
      } catch (err) {
        if (active) {
          setErrorMsg((err as Error).message || "Could not sync account with backend.");
        }
      }
    };

    finalize();
    return () => {
      active = false;
    };
  }, [exchangeSupabaseSession, router, searchParams]);

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] flex items-center justify-center px-4">
      <div className="lp-panel rounded-2xl max-w-md w-full p-8 text-center">
        {!errorMsg ? (
          <>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2B50EC]">
              Verifying Session
            </p>
            <h1 className="font-display text-[22px] font-extrabold text-[#18132B] mt-2">
              Completing your sign in...
            </h1>
            <p className="text-[13px] font-medium text-[#18132B]/65 mt-1">
              Syncing your account securely with LocalPulse.
            </p>
          </>
        ) : (
          <>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#B91C1C]">
              Sign In Error
            </p>
            <p className="text-[14px] font-semibold text-[#18132B] mt-2">
              {errorMsg}
            </p>
            <Link
              href="/auth"
              className="lp-btn mt-5 inline-flex px-5 py-2.5 rounded-lg bg-[#18132B] text-white text-[13px] font-bold"
            >
              Back to Sign In
            </Link>
          </>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] flex items-center justify-center text-[12px] font-bold uppercase text-[#18132B]">
          Completing sign in...
        </div>
      }
    >
      <CallbackContent />
    </Suspense>
  );
}
