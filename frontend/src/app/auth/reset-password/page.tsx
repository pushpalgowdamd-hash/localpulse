"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import { useState } from "react";
import { getSupabaseClient } from "@/lib/supabase";

export default function ResetPasswordPage() {
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      setErrorMsg("Password must be at least 8 characters and include a letter and number.");
      return;
    }
    if (password !== confirmPassword) {
      setErrorMsg("Passwords do not match.");
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg("Supabase Auth is not configured.");
      return;
    }

    setIsSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) {
        setErrorMsg(error.message);
      } else {
        setDone(true);
        setTimeout(() => router.replace("/auth"), 1800);
      }
    } catch (err) {
      setErrorMsg((err as Error).message || "Could not update password.");
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] flex items-center justify-center px-4 py-12">
      <div className="lp-panel rounded-2xl w-full max-w-md p-8">
        <h1 className="font-display text-[24px] font-extrabold text-[#18132B]">
          Set a new password
        </h1>
        <p className="text-[13px] text-[#18132B]/65 mt-1">
          Choose a strong password for your LocalPulse account.
        </p>

        {done ? (
          <div className="mt-5 rounded-lg border-[1.5px] border-[#18132B] bg-[#D1FAE5] p-4 text-[13px] font-semibold text-[#065F46]">
            Password updated successfully. Redirecting to sign in...
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
                New Password
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="w-4 h-4 text-[#18132B]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={2}
                />
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Min 8 chars, letter + number"
                  className="lp-input w-full h-11 pl-10 pr-3.5 rounded-lg text-[14px] font-medium"
                  required
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
                Confirm New Password
              </label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="lp-input mt-1.5 w-full h-11 px-3.5 rounded-lg text-[14px] font-medium"
                required
              />
            </div>

            {errorMsg && (
              <p className="text-[12px] font-bold text-[#B91C1C] rounded-lg border-[1.5px] border-[#18132B] bg-[#FEE2E2] p-3">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isSaving}
              className="lp-btn w-full h-11 rounded-lg bg-[#2B50EC] text-white text-[14px] font-bold hover:bg-[#18132B] disabled:opacity-50"
            >
              {isSaving ? "Saving..." : "Update Password"}
            </button>

            <div className="text-center">
              <Link
                href="/auth"
                className="text-[12px] font-semibold text-[#18132B]/65 hover:text-[#18132B] underline underline-offset-4"
              >
                Back to Sign In
              </Link>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
