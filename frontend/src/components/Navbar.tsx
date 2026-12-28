"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { motion } from "framer-motion";
import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";

export function Navbar() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/" || pathname.startsWith("/shop/");
    if (href === "/vendor") return pathname === "/vendor";
    if (href === "/analytics") {
      return pathname === "/analytics" || pathname === "/vendor/analytics";
    }
    return pathname.startsWith(href);
  };

  const centerLinks =
    user?.role === "vendor"
      ? [
          { href: "/", label: "Discover" },
          { href: "/vendor", label: "Dashboard" },
          { href: "/analytics", label: "Analytics" },
        ]
      : user?.role === "admin"
      ? [
          { href: "/", label: "Discover" },
          { href: "/admin", label: "Admin" },
          { href: "/vendor/register", label: "Add Shop" },
        ]
      : [
          { href: "/#discover", label: "Directory" },
          { href: "/#how-it-works", label: "How it works" },
          { href: "/vendor/register", label: "For Vendors" },
        ];

  return (
    <header className="sticky top-0 z-40 h-[68px] bg-white/95 backdrop-blur-md border-b border-slate-200">
      <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-display text-[20px] font-extrabold tracking-[-0.03em] text-slate-900 whitespace-nowrap group"
        >
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-600 text-white text-[13px] font-extrabold shadow-sm">
            L
          </span>
          <span>
            Local<span className="text-emerald-600">Pulse</span>
          </span>
        </Link>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-full p-1"
        >
          {centerLinks.map((item) => {
            const active = item.href.startsWith("/#")
              ? pathname === "/" && item.label === "Directory"
              : isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative px-4 py-1.5 rounded-full text-[13px] font-semibold transition-colors ${
                  active
                    ? "text-emerald-900"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="saas-nav-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-white shadow-sm border border-slate-200/80"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="hidden md:flex items-center gap-2.5 shrink-0">
          {user ? (
            <div className="flex items-center gap-2.5">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold capitalize text-emerald-700">
                {user.role}
              </span>
              <button
                type="button"
                onClick={signOut}
                className="px-3 py-1.5 rounded-lg text-[13px] font-semibold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="px-3.5 py-2 rounded-lg text-[13px] font-semibold text-slate-700 hover:text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap"
            >
              Sign in
            </Link>
          )}

          <Link
            href="/#directory"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold shadow-sm hover:bg-emerald-700 transition-colors whitespace-nowrap"
          >
            <span>Browse shops</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.4} />
          </Link>
        </div>

        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          aria-label="Toggle menu"
          className="md:hidden inline-flex items-center justify-center p-2 rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50"
        >
          {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {mobileOpen && (
        <div className="md:hidden bg-white border-b border-slate-200 px-4 py-3 space-y-1 shadow-lg">
          {centerLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className="block px-3 py-2 rounded-lg text-[14px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700"
            >
              {item.label}
            </Link>
          ))}
          <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between gap-2">
            {user ? (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  signOut();
                }}
                className="px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                Sign out
              </button>
            ) : (
              <Link
                href="/auth"
                onClick={() => setMobileOpen(false)}
                className="px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-700 hover:bg-slate-100"
              >
                Sign in
              </Link>
            )}
            <Link
              href="/#directory"
              onClick={() => setMobileOpen(false)}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold"
            >
              Browse shops
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
