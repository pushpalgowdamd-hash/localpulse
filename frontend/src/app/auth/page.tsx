"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Lock,
  MapPin,
  Phone,
  Shield,
  ShoppingBag,
  Store,
  User as UserIcon,
} from "lucide-react";
import { Suspense, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import type { DemoAccount, UserRole } from "@/lib/types";

const ROLE_OPTIONS: { value: UserRole; label: string }[] = [
  { value: "customer", label: "Customer" },
  { value: "vendor", label: "Shopkeeper / Vendor" },
  { value: "admin", label: "Admin" },
];

function AuthContent() {
  const { signIn, signUp, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const forbiddenError = searchParams.get("error") === "forbidden";

  const [role, setRole] = useState<UserRole>(
    nextPath?.startsWith("/admin")
      ? "admin"
      : nextPath?.startsWith("/vendor") || nextPath?.startsWith("/analytics")
      ? "vendor"
      : "customer"
  );
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [demoLoadingRole, setDemoLoadingRole] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    forbiddenError
      ? "Your current role does not have permission for that page. Sign in with an authorized account."
      : null
  );

  const { data: stats } = useQuery({
    queryKey: ["public-auth-stats"],
    queryFn: api.getPublicStats,
    staleTime: 60_000,
  });

  const { data: demoAccounts = [] } = useQuery({
    queryKey: ["auth-demo-accounts"],
    queryFn: api.getDemoAccounts,
    staleTime: 60_000,
  });

  const redirectForRole = (loggedRole: UserRole) => {
    if (loggedRole === "admin") {
      router.replace(nextPath && nextPath.startsWith("/admin") ? nextPath : "/admin");
    } else if (loggedRole === "vendor") {
      router.replace(
        nextPath && (nextPath.startsWith("/vendor") || nextPath.startsWith("/analytics"))
          ? nextPath
          : "/vendor"
      );
    } else {
      router.replace(nextPath && nextPath.startsWith("/shop") ? nextPath : "/");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const cleanPhone = phone.trim();
    const cleanOtp = otp.trim();
    if (cleanPhone.length < 8) {
      setErrorMsg("Enter a valid phone number (at least 8 digits).");
      return;
    }
    if (cleanOtp.length < 4) {
      setErrorMsg("Enter the verification OTP (demo: 123456).");
      return;
    }
    if (mode === "signup" && name.trim().length < 2) {
      setErrorMsg("Enter your full name to create an account.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "signup") {
        if (role === "admin") {
          setErrorMsg("Administrator accounts cannot be self-registered.");
          setIsSubmitting(false);
          return;
        }
        const created = await signUp({
          name: name.trim(),
          phone: cleanPhone,
          otp: cleanOtp,
          role,
        });
        redirectForRole(created.role);
      } else {
        const loggedUser = await signIn(cleanPhone, cleanOtp, role);
        redirectForRole(loggedUser.role);
      }
    } catch (err) {
      setErrorMsg((err as Error).message || "Authentication failed.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickDemo = async (acc: DemoAccount) => {
    setErrorMsg(null);
    setDemoLoadingRole(acc.role);
    try {
      const loggedUser = await signIn(acc.phone, "123456", acc.role);
      redirectForRole(loggedUser.role);
    } catch (err) {
      setErrorMsg((err as Error).message || "Demo sign-in failed.");
    } finally {
      setDemoLoadingRole(null);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] grid grid-cols-1 lg:grid-cols-12">
      {/* Left Marigold Brand Panel */}
      <aside className="lg:col-span-5 bg-[#FFCC29] border-b-[1.5px] lg:border-b-0 lg:border-r-[1.5px] border-[#18132B] p-8 sm:p-12 flex flex-col justify-between">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#FFF8EB] border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]">
            <MapPin className="w-3.5 h-3.5 text-[#FF5A36]" strokeWidth={2.3} />
            <span>Live Neighborhood Network</span>
          </div>

          <h1 className="font-display text-[36px] sm:text-[44px] font-extrabold tracking-[-0.03em] leading-[1.05] text-[#18132B] mt-6">
            One account for shoppers, merchants, and trust admins.
          </h1>
          <p className="text-[15px] font-medium text-[#18132B]/80 mt-4 leading-relaxed max-w-md">
            Check real-time shelf availability, hold essentials for 15-minute
            pickup on WhatsApp, or manage stock and local demand analytics for
            your own shop.
          </p>

          <ul className="mt-8 space-y-3 text-[14px] font-semibold text-[#18132B]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#18132B] mt-0.5 shrink-0" strokeWidth={2.3} />
              <span>Real PostGIS distance sorting from your live GPS location.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#18132B] mt-0.5 shrink-0" strokeWidth={2.3} />
              <span>Multilingual search &amp; WhatsApp updates with fast LLM fallback.</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#18132B] mt-0.5 shrink-0" strokeWidth={2.3} />
              <span>Role-isolated JWT sessions scoped strictly to your permissions.</span>
            </li>
          </ul>
        </div>

        {/* Live DB-Driven Counts */}
        <div className="mt-10 grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#FFF8EB] border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] p-3.5">
            <p className="font-display text-[24px] font-extrabold text-[#18132B] tabular-nums leading-none">
              {stats ? stats.total_shops : "—"}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65 mt-1.5">
              Shops Live
            </p>
          </div>
          <div className="rounded-xl bg-[#FFF8EB] border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] p-3.5">
            <p className="font-display text-[24px] font-extrabold text-[#18132B] tabular-nums leading-none">
              {stats ? stats.total_products : "—"}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65 mt-1.5">
              Indexed Items
            </p>
          </div>
          <div className="rounded-xl bg-[#FFF8EB] border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] p-3.5">
            <p className="font-display text-[24px] font-extrabold text-[#18132B] tabular-nums leading-none">
              {stats ? stats.total_searches : "—"}
            </p>
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65 mt-1.5">
              Searches
            </p>
          </div>
        </div>
      </aside>

      {/* Right Auth Form Card */}
      <main className="lg:col-span-7 flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-[480px] lp-panel rounded-2xl p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-[24px] font-extrabold tracking-[-0.02em] text-[#18132B]">
                {mode === "login" ? "Sign in" : "Create account"}
              </h2>
              <p className="text-[13px] font-medium text-[#18132B]/65 mt-0.5">
                {mode === "login"
                  ? "Select your role and authenticate with OTP."
                  : "Join as a customer or shopkeeper in seconds."}
              </p>
            </div>

            {/* Login / Sign Up Switch */}
            <div className="inline-flex rounded-lg border-[1.5px] border-[#18132B] bg-[#FFF8EB] p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setMode("login");
                  setErrorMsg(null);
                }}
                className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors ${
                  mode === "login" ? "bg-[#18132B] text-white" : "text-[#18132B]"
                }`}
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  if (role === "admin") setRole("customer");
                  setErrorMsg(null);
                }}
                className={`px-3 py-1 rounded-md text-[12px] font-bold transition-colors ${
                  mode === "signup" ? "bg-[#18132B] text-white" : "text-[#18132B]"
                }`}
              >
                Sign Up
              </button>
            </div>
          </div>

          {user && (
            <div className="mt-4 rounded-lg bg-[#FFF8EB] border-[1.5px] border-[#18132B] px-3.5 py-2.5 text-[12px] font-medium text-[#18132B]">
              Signed in as{" "}
              <span className="font-extrabold">
                {user.name} ({user.role})
              </span>
            </div>
          )}

          {/* Segmented Role Switcher */}
          <div className="mt-6">
            <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65 mb-2">
              Account Role
            </span>
            <div className="grid grid-cols-3 gap-1.5 bg-[#FFF8EB] border-[1.5px] border-[#18132B] rounded-xl p-1">
              {ROLE_OPTIONS.filter((opt) => mode === "login" || opt.value !== "admin").map(
                (opt) => {
                  const active = role === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => {
                        setRole(opt.value);
                        setErrorMsg(null);
                      }}
                      className={`py-2 px-2 rounded-lg text-[12px] font-bold transition-colors truncate ${
                        active
                          ? "bg-[#18132B] text-white"
                          : "text-[#18132B]/75 hover:bg-[#FFCC29]/50 hover:text-[#18132B]"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                }
              )}
            </div>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === "signup" && (
              <div>
                <label
                  htmlFor="auth-name"
                  className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70"
                >
                  Full Name
                </label>
                <div className="relative mt-1.5">
                  <UserIcon
                    className="w-4 h-4 text-[#18132B]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={2}
                  />
                  <input
                    id="auth-name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Your name"
                    className="lp-input w-full h-11 pl-10 pr-3.5 rounded-lg text-[14px] font-semibold"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-phone"
                className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70"
              >
                Phone Number
              </label>
              <div className="relative mt-1.5">
                <Phone
                  className="w-4 h-4 text-[#18132B]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={2}
                />
                <input
                  id="auth-phone"
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9198XXXXXXXX"
                  className="lp-input w-full h-11 pl-10 pr-3.5 rounded-lg text-[14px] font-semibold tabular-nums"
                  required
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="auth-otp"
                className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70"
              >
                One-Time Passcode (OTP)
              </label>
              <div className="relative mt-1.5">
                <Lock
                  className="w-4 h-4 text-[#18132B]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={2}
                />
                <input
                  id="auth-otp"
                  type="password"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  placeholder="123456"
                  className="lp-input w-full h-11 pl-10 pr-3.5 rounded-lg text-[14px] font-semibold tabular-nums"
                  required
                />
              </div>
              <p className="text-[11px] font-medium text-[#18132B]/55 mt-1">
                Demo environment OTP: <span className="font-bold tabular-nums">123456</span>
              </p>
            </div>

            {errorMsg && (
              <p className="text-[12px] font-bold text-[#B91C1C] rounded-lg border-[1.5px] border-[#18132B] bg-[#FEE2E2] p-3">
                {errorMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting}
              className="lp-btn w-full h-11 rounded-lg bg-[#2B50EC] text-white text-[14px] font-bold hover:bg-[#18132B] inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>
                {isSubmitting
                  ? "Verifying..."
                  : mode === "login"
                  ? `Sign in as ${role === "vendor" ? "Vendor" : role === "admin" ? "Admin" : "Customer"}`
                  : `Create ${role === "vendor" ? "Vendor" : "Customer"} Account`}
              </span>
              <ArrowRight className="w-4 h-4" strokeWidth={2.2} />
            </button>
          </form>

          {/* One-Click Quick Demo Access (All 3 Roles, Backend-Issued Real JWTs) */}
          <div className="mt-6 pt-5 border-t-[1.5px] border-[#18132B]/15">
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65">
                Quick Demo Access
              </span>
              <span className="text-[11px] font-medium text-[#18132B]/50">
                Issues real JWT
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(demoAccounts.length > 0
                ? demoAccounts
                : [
                    { role: "customer" as const, label: "Try as Customer", phone: "919800000099", name: "Demo Customer" },
                    { role: "vendor" as const, label: "Try as Vendor", phone: "919800000005", name: "Demo Vendor" },
                    { role: "admin" as const, label: "Try as Admin", phone: "919999999999", name: "Admin" },
                  ]
              ).map((acc) => {
                const isBusy = demoLoadingRole === acc.role;
                const Icon =
                  acc.role === "customer"
                    ? ShoppingBag
                    : acc.role === "vendor"
                    ? Store
                    : Shield;
                const bgClass =
                  acc.role === "customer"
                    ? "bg-[#10B981]/15 hover:bg-[#10B981] text-[#18132B]"
                    : acc.role === "vendor"
                    ? "bg-[#FFCC29]/35 hover:bg-[#FFCC29] text-[#18132B]"
                    : "bg-[#FFF8EB] hover:bg-[#18132B] hover:text-white text-[#18132B]";
                return (
                  <button
                    key={acc.role}
                    type="button"
                    disabled={demoLoadingRole !== null}
                    onClick={() => handleQuickDemo(acc)}
                    className={`lp-btn py-2.5 px-2.5 rounded-lg text-[12px] font-bold flex flex-col items-center justify-center gap-1 disabled:opacity-50 ${bgClass}`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={2.1} />
                    <span className="whitespace-nowrap">
                      {isBusy ? "Signing in..." : acc.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mt-5 pt-4 border-t-[1.5px] border-[#18132B]/15 text-center">
            <Link
              href="/vendor/register"
              className="text-[12px] font-bold text-[#2B50EC] hover:text-[#18132B] underline underline-offset-4 inline-flex items-center gap-1"
            >
              <Store className="w-3.5 h-3.5" strokeWidth={2.2} />
              <span>Own a neighborhood shop? Open vendor onboarding</span>
            </Link>
          </div>
        </div>
      </main>
    </div>
  );
}

export default function AuthPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] flex items-center justify-center text-[12px] font-bold uppercase text-[#18132B]">
          Loading...
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
