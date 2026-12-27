"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MapPin,
  Store,
  User as UserIcon,
} from "lucide-react";
import { Suspense, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import { getSupabaseClient, isSupabaseAuthConfigured } from "@/lib/supabase";

type PublicRole = "customer" | "vendor";
type AuthMode = "signin" | "signup" | "forgot";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validatePassword(pw: string): string | null {
  if (pw.length < 8) return "Password must be at least 8 characters.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) {
    return "Password must include at least one letter and one number.";
  }
  return null;
}

function friendlyAuthError(msg: string): string {
  const lower = (msg || "").toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Incorrect email or password. Please try again.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please confirm your email address first using the link we sent to your inbox.";
  }
  if (lower.includes("already registered") || lower.includes("already exists")) {
    return "An account with this email already exists. Try signing in instead.";
  }
  if (lower.includes("rate limit")) {
    return "Too many attempts. Please wait a moment and try again.";
  }
  return msg || "Authentication failed. Please try again.";
}

function AuthContent() {
  const { exchangeSupabaseSession, user } = useAuth();
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const initialRoleParam = searchParams.get("role");
  const forbiddenError = searchParams.get("error") === "forbidden";

  const [role, setRole] = useState<PublicRole>(
    initialRoleParam === "vendor" ||
      nextPath?.startsWith("/vendor") ||
      nextPath?.startsWith("/analytics")
      ? "vendor"
      : "customer"
  );
  const [mode, setMode] = useState<AuthMode>("signin");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(
    forbiddenError
      ? "You do not have permission to open that page with your current account."
      : null
  );
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [bgPhotoFailed, setBgPhotoFailed] = useState(false);

  const supabaseReady = isSupabaseAuthConfigured();

  const { data: stats } = useQuery({
    queryKey: ["public-auth-stats"],
    queryFn: api.getPublicStats,
    staleTime: 60_000,
  });

  const redirectAfterAuth = (loggedUser: { role: string; shop_id?: string | null }) => {
    if (loggedUser.role === "admin") {
      router.replace("/admin");
      return;
    }
    if (loggedUser.role === "vendor") {
      if (!loggedUser.shop_id) {
        router.replace("/vendor/register");
        return;
      }
      router.replace(
        nextPath && (nextPath.startsWith("/vendor") || nextPath.startsWith("/analytics"))
          ? nextPath
          : "/vendor"
      );
      return;
    }
    router.replace(nextPath && nextPath.startsWith("/shop") ? nextPath : "/");
  };

  const handleGoogleSignIn = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg(
        "Google sign-in is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    setIsGoogleLoading(true);
    try {
      try {
        window.sessionStorage.setItem("lp_oauth_role", role);
        if (nextPath) window.sessionStorage.setItem("lp_oauth_next", nextPath);
      } catch {
        // ignore storage errors
      }
      const redirectTo = `${window.location.origin}/auth/callback?role=${encodeURIComponent(role)}${
        nextPath ? `&next=${encodeURIComponent(nextPath)}` : ""
      }`;
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) {
        setErrorMsg(friendlyAuthError(error.message));
        setIsGoogleLoading(false);
      }
    } catch (err) {
      setErrorMsg(friendlyAuthError((err as Error).message));
      setIsGoogleLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    const supabase = getSupabaseClient();
    if (!supabase) {
      setErrorMsg(
        "Email authentication is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setErrorMsg("Enter a valid email address.");
      return;
    }

    if (mode === "forgot") {
      setIsSubmitting(true);
      try {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });
        if (error) {
          setErrorMsg(friendlyAuthError(error.message));
        } else {
          setInfoMsg(
            "Password reset link sent. Check your inbox (and spam folder) to choose a new password."
          );
        }
      } catch (err) {
        setErrorMsg(friendlyAuthError((err as Error).message));
      } finally {
        setIsSubmitting(false);
      }
      return;
    }

    if (mode === "signup") {
      if (fullName.trim().length < 2) {
        setErrorMsg("Enter your full name.");
        return;
      }
      const pwError = validatePassword(password);
      if (pwError) {
        setErrorMsg(pwError);
        return;
      }
    } else if (!password) {
      setErrorMsg("Enter your password.");
      return;
    }

    setIsSubmitting(true);
    try {
      if (mode === "signup") {
        const callbackUrl = `${window.location.origin}/auth/callback?role=${encodeURIComponent(role)}${
          nextPath ? `&next=${encodeURIComponent(nextPath)}` : ""
        }`;
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: callbackUrl,
            data: {
              full_name: fullName.trim(),
              requested_role: role,
            },
          },
        });
        if (error) {
          setErrorMsg(friendlyAuthError(error.message));
          return;
        }
        if (data.session?.access_token) {
          const syncedUser = await exchangeSupabaseSession(
            data.session.access_token,
            role,
            fullName.trim()
          );
          redirectAfterAuth(syncedUser);
        } else {
          setInfoMsg(
            `Confirmation link sent to ${cleanEmail}. Verify your email, then return here to sign in.`
          );
          setMode("signin");
          setPassword("");
        }
      } else {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (error) {
          setErrorMsg(friendlyAuthError(error.message));
          return;
        }
        if (!data.session?.access_token) {
          setErrorMsg("Could not establish a verified session. Please try again.");
          return;
        }
        const syncedUser = await exchangeSupabaseSession(
          data.session.access_token,
          role
        );
        redirectAfterAuth(syncedUser);
      }
    } catch (err) {
      setErrorMsg(friendlyAuthError((err as Error).message));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F5F5F0] grid grid-cols-1 lg:grid-cols-12">
      {/* Right Brand Panel — Clearly Visible Vendor Photo on Dark Charcoal */}
      <aside className="order-1 lg:order-2 relative overflow-hidden bg-[#111112] flex flex-col justify-between p-6 sm:p-8 lg:p-10 lg:col-span-5 border-b lg:border-b-0 lg:border-l border-white/10">
        {/* Layer 1: Clearly visible local vendor photo */}
        {!bgPhotoFailed && (
          <img
            src="/images/auth-vendor.png"
            alt="Local neighborhood shopkeeper"
            onError={() => setBgPhotoFailed(true)}
            className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_20%] scale-105 opacity-80 blur-[1px]"
          />
        )}

        {/* Layer 2: Sleek dark editorial fade veil for crisp text readability */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#111112]/80 via-[#111112]/30 to-[#111112]/90"
        />

        {/* Layer 3: Foreground editorial content */}
        <div className="relative z-10">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#111112]/80 backdrop-blur-md border border-[#D2FF00]/40 text-[10px] font-bold uppercase tracking-[0.1em] text-[#D2FF00]">
            <MapPin className="w-3.5 h-3.5 text-[#D2FF00]" strokeWidth={2.3} />
            <span>Live Neighborhood Network</span>
          </div>

          <h1 className="text-3xl lg:text-4xl leading-tight tracking-[-0.03em] text-[#F5F5F0] mt-4 lg:mt-6 drop-shadow-sm">
            <span className="font-display font-extrabold block">Real shelves,</span>
            <span className="font-serif italic font-normal text-[#D2FF00]">
              verified by local shopkeepers.
            </span>
          </h1>
          <p className="text-sm lg:text-base font-medium text-[#F5F5F0]/85 max-w-md mt-2.5 lg:mt-4 leading-relaxed drop-shadow-sm">
            See what&apos;s in stock down the road, hold it on WhatsApp for 15
            minutes, and skip wasted trips.
          </p>

          <ul className="hidden lg:block mt-7 space-y-2.5 text-sm font-semibold text-[#F5F5F0]">
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D2FF00] mt-0.5 shrink-0" strokeWidth={2.3} />
              <span>Live distance from where you stand</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D2FF00] mt-0.5 shrink-0" strokeWidth={2.3} />
              <span>Search in any language or script</span>
            </li>
            <li className="flex items-start gap-2.5">
              <CheckCircle2 className="w-4 h-4 text-[#D2FF00] mt-0.5 shrink-0" strokeWidth={2.3} />
              <span>Fast 15-minute pickup hold via WhatsApp</span>
            </li>
          </ul>
        </div>

        <div className="relative z-10 mt-5 lg:mt-10 grid grid-cols-3 gap-2.5 lg:gap-3">
          <div className="rounded-xl bg-[#111112]/80 backdrop-blur-md border border-white/15 p-3 lg:p-3.5">
            <p className="font-display text-xl lg:text-[24px] font-extrabold text-[#D2FF00] tabular-nums leading-none">
              {stats ? stats.total_shops : "—"}
            </p>
            <p className="text-[10px] lg:text-[11px] font-bold uppercase tracking-[0.06em] text-[#F5F5F0]/75 mt-1.5">
              Shops Live
            </p>
          </div>
          <div className="rounded-xl bg-[#111112]/80 backdrop-blur-md border border-white/15 p-3 lg:p-3.5">
            <p className="font-display text-xl lg:text-[24px] font-extrabold text-[#D2FF00] tabular-nums leading-none">
              {stats ? stats.total_products : "—"}
            </p>
            <p className="text-[10px] lg:text-[11px] font-bold uppercase tracking-[0.06em] text-[#F5F5F0]/75 mt-1.5">
              Indexed Items
            </p>
          </div>
          <div className="rounded-xl bg-[#111112]/80 backdrop-blur-md border border-white/15 p-3 lg:p-3.5">
            <p className="font-display text-xl lg:text-[24px] font-extrabold text-[#D2FF00] tabular-nums leading-none">
              {stats ? stats.total_searches : "—"}
            </p>
            <p className="text-[10px] lg:text-[11px] font-bold uppercase tracking-[0.06em] text-[#F5F5F0]/75 mt-1.5">
              Searches
            </p>
          </div>
        </div>
      </aside>

      {/* Left Clean Auth Form Card with Lively Kinetic Backdrop */}
      <main className="order-2 lg:order-1 lg:col-span-7 relative overflow-hidden flex items-center justify-center p-6 sm:p-12 bg-[#F5F5F0]">
        {/* Lively subtle grid + neon lime & emerald ambient glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-45"
          style={{
            backgroundImage:
              "radial-gradient(#111111 0.85px, transparent 0.85px)",
            backgroundSize: "24px 24px",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 -left-24 w-80 h-80 rounded-full bg-[#D2FF00]/45 blur-3xl animate-pulse"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-24 -right-16 w-80 h-80 rounded-full bg-[#10B981]/20 blur-3xl"
        />

        <div className="relative z-10 w-full max-w-[460px] bg-white/95 backdrop-blur-md border border-[#E2E2DA] shadow-[0_16px_40px_rgba(17,17,18,0.08)] rounded-2xl p-6 sm:p-8">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-[24px] font-extrabold tracking-[-0.02em] text-[#111111]">
                {mode === "signin"
                  ? "Sign in to LocalPulse"
                  : mode === "signup"
                  ? "Create your account"
                  : "Reset your password"}
              </h2>
              <p className="text-[13px] font-medium text-[#111111]/65 mt-0.5">
                {mode === "signin"
                  ? "Continue with Google or your email address."
                  : mode === "signup"
                  ? "Start shopping locally or list your shop."
                  : "We will email you a secure password reset link."}
              </p>
            </div>
          </div>

          {!supabaseReady && (
            <div className="mt-4 rounded-lg border border-[#E2E2DA] bg-[#FEF3C7] px-3.5 py-2.5 text-[12px] font-semibold text-[#92400E]">
              Supabase Auth keys are missing in this environment. Set{" "}
              <code className="font-mono">NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
              <code className="font-mono">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
            </div>
          )}

          {user && (
            <div className="mt-4 rounded-lg bg-[#F5F5F0] border border-[#E2E2DA] px-3.5 py-2.5 text-[12px] font-medium text-[#111111]">
              Signed in as{" "}
              <span className="font-extrabold">
                {user.email || user.name}
              </span>
            </div>
          )}

          {mode !== "forgot" && (
            <>
              {/* Public Role Switcher: Customer | Shopkeeper ONLY */}
              <div className="mt-5">
                <span className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#111111]/65 mb-2">
                  I am a
                </span>
                <div className="grid grid-cols-2 gap-1.5 bg-[#F5F5F0] border border-[#E2E2DA] rounded-xl p-1">
                  <button
                    type="button"
                    onClick={() => setRole("customer")}
                    className={`py-2 px-3 rounded-lg text-[13px] font-bold transition-colors ${
                      role === "customer"
                        ? "bg-[#059669] text-white"
                        : "text-[#111111]/75 hover:bg-[#D2FF00]/50 hover:text-[#111111]"
                    }`}
                  >
                    Customer
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole("vendor")}
                    className={`py-2 px-3 rounded-lg text-[13px] font-bold transition-colors ${
                      role === "vendor"
                        ? "bg-[#059669] text-white"
                        : "text-[#111111]/75 hover:bg-[#D2FF00]/50 hover:text-[#111111]"
                    }`}
                  >
                    Shopkeeper
                  </button>
                </div>
              </div>

              {/* Primary Google OAuth Button */}
              <button
                type="button"
                disabled={isGoogleLoading || isSubmitting}
                onClick={handleGoogleSignIn}
                className="lp-btn mt-5 w-full h-11 rounded-lg bg-white text-[#111111] text-[14px] font-bold hover:bg-[#F5F5F0] inline-flex items-center justify-center gap-2.5 disabled:opacity-50"
              >
                <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                <span>{isGoogleLoading ? "Redirecting to Google..." : "Continue with Google"}</span>
              </button>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3">
                <span className="h-[1px] flex-1 bg-[#111112]/15" />
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#111111]/50">
                  Or with email
                </span>
                <span className="h-[1px] flex-1 bg-[#111112]/15" />
              </div>

              {/* Sign In / Sign Up Tabs */}
              <div className="grid grid-cols-2 border-b border-[#E2E2DA]/15 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`pb-2.5 text-[13px] font-bold border-b-[2px] transition-colors ${
                    mode === "signin"
                      ? "border-[#059669] text-[#111111]"
                      : "border-transparent text-[#111111]/55 hover:text-[#111111]"
                  }`}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setErrorMsg(null);
                    setInfoMsg(null);
                  }}
                  className={`pb-2.5 text-[13px] font-bold border-b-[2px] transition-colors ${
                    mode === "signup"
                      ? "border-[#059669] text-[#111111]"
                      : "border-transparent text-[#111111]/55 hover:text-[#111111]"
                  }`}
                >
                  Sign Up
                </button>
              </div>
            </>
          )}

          <form onSubmit={handleEmailSubmit} className="space-y-4">
            {mode === "signup" && (
              <div>
                <label
                  htmlFor="auth-fullname"
                  className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#111111]/70"
                >
                  Full Name
                </label>
                <div className="relative mt-1.5">
                  <UserIcon
                    className="w-4 h-4 text-[#111111]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={2}
                  />
                  <input
                    id="auth-fullname"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your full name"
                    autoComplete="name"
                    className="lp-input w-full h-11 pl-10 pr-3.5 rounded-lg text-[14px] font-medium"
                    required
                  />
                </div>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-email"
                className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#111111]/70"
              >
                Email Address
              </label>
              <div className="relative mt-1.5">
                <Mail
                  className="w-4 h-4 text-[#111111]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={2}
                />
                <input
                  id="auth-email"
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  className="lp-input w-full h-11 pl-10 pr-3.5 rounded-lg text-[14px] font-medium"
                  required
                />
              </div>
            </div>

            {mode !== "forgot" && (
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="auth-password"
                    className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#111111]/70"
                  >
                    Password
                  </label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setErrorMsg(null);
                        setInfoMsg(null);
                      }}
                      className="text-[11px] font-bold text-[#059669] hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative mt-1.5">
                  <Lock
                    className="w-4 h-4 text-[#111111]/50 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={2}
                  />
                  <input
                    id="auth-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={
                      mode === "signup" ? "Min 8 chars, letter + number" : "Enter password"
                    }
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    className="lp-input w-full h-11 pl-10 pr-10 rounded-lg text-[14px] font-medium"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#111111]/55 hover:text-[#111111]"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" strokeWidth={2} />
                    ) : (
                      <Eye className="w-4 h-4" strokeWidth={2} />
                    )}
                  </button>
                </div>
              </div>
            )}

            {errorMsg && (
              <p className="text-[12px] font-bold text-[#B91C1C] rounded-lg border border-[#E2E2DA] bg-[#FEE2E2] p-3">
                {errorMsg}
              </p>
            )}

            {infoMsg && (
              <p className="text-[12px] font-semibold text-[#065F46] rounded-lg border border-[#E2E2DA] bg-[#D1FAE5] p-3">
                {infoMsg}
              </p>
            )}

            <button
              type="submit"
              disabled={isSubmitting || isGoogleLoading}
              className="lp-btn w-full h-11 rounded-lg bg-[#059669] text-white text-[14px] font-bold hover:bg-[#111112] inline-flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <span>
                {isSubmitting
                  ? "Please wait..."
                  : mode === "signin"
                  ? "Sign In"
                  : mode === "signup"
                  ? "Create Account"
                  : "Send Reset Link"}
              </span>
              <ArrowRight className="w-4 h-4" strokeWidth={2.2} />
            </button>

            {mode === "forgot" && (
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setErrorMsg(null);
                  setInfoMsg(null);
                }}
                className="w-full text-[12px] font-bold text-[#111111]/70 hover:text-[#111111] underline underline-offset-4"
              >
                Back to Sign In
              </button>
            )}
          </form>

          {role === "vendor" && mode !== "forgot" && (
            <p className="mt-5 pt-4 border-t border-[#E2E2DA]/12 text-[12px] font-medium text-[#111111]/65 flex items-start gap-2">
              <Store className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" strokeWidth={2.2} />
              <span>
                New shopkeepers are guided through storefront setup right after
                signing in.
              </span>
            </p>
          )}

          <div className="mt-4 text-center">
            <Link
              href="/"
              className="text-[12px] font-semibold text-[#111111]/60 hover:text-[#111111]"
            >
              Continue browsing nearby stock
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
        <div className="min-h-[calc(100vh-72px)] bg-[#F5F5F0] flex items-center justify-center text-[12px] font-bold uppercase text-[#111111]">
          Loading...
        </div>
      }
    >
      <AuthContent />
    </Suspense>
  );
}
