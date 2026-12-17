"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Lock, Phone, Shield } from "lucide-react";
import { Suspense, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

const DEMO_ACCOUNTS = [
  { label: "Vendor: Shree Guna Store", phone: "919800000005", otp: "123456" },
  { label: "Vendor: Haryana Jalebi Centre", phone: "919800000001", otp: "123456" },
  { label: "Admin", phone: "919999999999", otp: "123456" },
];

function LoginContent() {
  const { signIn, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const forbiddenError = searchParams.get("error") === "forbidden";

  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [showDemo, setShowDemo] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    forbiddenError
      ? "Access denied for your current role. Sign in with an authorized account."
      : null
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setIsSubmitting(true);
    try {
      const loggedUser = await signIn(phone.trim(), otp.trim());
      if (loggedUser.role === "admin") {
        router.replace(nextPath && nextPath.startsWith("/admin") ? nextPath : "/admin");
      } else if (loggedUser.role === "vendor") {
        router.replace(nextPath && nextPath.startsWith("/vendor") ? nextPath : "/vendor");
      } else {
        router.replace("/");
      }
    } catch (err) {
      setErrorMsg((err as Error).message || "Sign in failed");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-62px)] flex items-center justify-center px-4 py-12">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="w-full max-w-md rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-6 sm:p-8"
      >
        <div className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
          <Shield className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.6} />
          <span>Role-Based Access Control</span>
        </div>

        <h1 className="text-[28px] font-semibold tracking-[-0.03em] text-[#F4F4F5] mt-2">
          Sign in to LocalPulse
        </h1>
        <p className="text-[13px] text-[#A1A1AA] mt-1">
          Authenticate with your registered vendor or administrator phone number.
        </p>

        {user && (
          <div className="mt-4 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] px-3.5 py-2.5 text-[12px] text-[#A1A1AA]">
            Currently signed in as{" "}
            <span className="text-[#F4F4F5] font-medium">
              {user.name} ({user.role})
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="login-phone"
              className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]"
            >
              Phone Number
            </label>
            <div className="relative mt-1.5">
              <Phone
                className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.6}
              />
              <input
                id="login-phone"
                type="text"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="919800000005"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] tabular-nums focus:border-white/30 focus:outline-none"
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-otp"
              className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]"
            >
              One-Time Passcode (OTP)
            </label>
            <div className="relative mt-1.5">
              <Lock
                className="w-4 h-4 text-[#71717A] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.6}
              />
              <input
                id="login-otp"
                type="password"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                placeholder="123456"
                className="w-full h-11 pl-10 pr-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] tabular-nums focus:border-white/30 focus:outline-none"
                required
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-[12px] text-rose-300 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
              {errorMsg}
            </p>
          )}

          <motion.button
            type="submit"
            whileTap={{ scale: 0.96 }}
            disabled={isSubmitting}
            className="w-full py-3 rounded-full bg-[#F4F4F5] text-[#050507] text-[13px] font-semibold hover:bg-white transition-colors disabled:opacity-50"
          >
            {isSubmitting ? "Verifying..." : "Continue"}
          </motion.button>
        </form>

        {/* Collapsible Judge Demo Access */}
        <div className="mt-6 pt-5 border-t border-white/[0.08]">
          <button
            type="button"
            onClick={() => setShowDemo((prev) => !prev)}
            className="w-full flex items-center justify-between text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
          >
            <span className="font-medium uppercase tracking-[0.08em] text-[11px]">
              Judge Demo Access
            </span>
            <ChevronDown
              className={`w-4 h-4 transition-transform duration-150 ${
                showDemo ? "rotate-180" : ""
              }`}
              strokeWidth={1.6}
            />
          </button>

          <AnimatePresence>
            {showDemo && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="pt-3 space-y-2">
                  <p className="text-[11px] text-[#71717A]">
                    Select a seeded role below to fill credentials (OTP: 123456):
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {DEMO_ACCOUNTS.map((acc) => (
                      <motion.button
                        key={acc.phone}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => {
                          setPhone(acc.phone);
                          setOtp(acc.otp);
                          setErrorMsg(null);
                        }}
                        className="px-3 py-1.5 rounded-full border border-white/[0.10] bg-[#0A0B0D]/90 text-[11px] text-[#F4F4F5] hover:border-white/[0.25] transition-colors"
                      >
                        {acc.label}
                      </motion.button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </motion.div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-62px)] flex items-center justify-center text-[12px] text-[#A1A1AA]">
          Loading...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
