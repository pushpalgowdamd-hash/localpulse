"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";

export function Navbar() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();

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
          { href: "/vendor", label: "My Shop" },
          { href: "/analytics", label: "Analytics" },
        ]
      : user?.role === "admin"
      ? [
          { href: "/", label: "Discover" },
          { href: "/admin", label: "Admin" },
          { href: "/vendor/register", label: "Add Shop" },
        ]
      : [
          { href: "/#discover", label: "Discover" },
          { href: "/#how-it-works", label: "How it works" },
          { href: "/vendor/register", label: "For shopkeepers" },
        ];

  return (
    <header className="sticky top-0 z-40 h-[72px] bg-[#111112]/95 backdrop-blur-xl border-b border-white/[0.08]">
      <div className="max-w-[1400px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2 font-display text-[20px] sm:text-[22px] font-extrabold tracking-[-0.04em] uppercase text-[#F5F5F0] whitespace-nowrap group"
        >
          <span>localpulse</span>
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#D2FF00] transition-transform duration-300 group-hover:scale-125" />
        </Link>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1 bg-[#1A1A1A] border border-white/[0.08] rounded-full p-1"
        >
          {centerLinks.map((item) => {
            const active =
              item.href.startsWith("/#")
                ? pathname === "/" && item.label === "Discover"
                : isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.09em] transition-colors ${
                  active
                    ? "text-[#111111]"
                    : "text-[#F5F5F0]/75 hover:text-[#F5F5F0]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="ln-nav-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-full bg-[#D2FF00] -z-0"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-3 shrink-0">
          {user ? (
            <div className="flex items-center gap-2.5">
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[#1A1A1A] border border-[#D2FF00]/35 text-[10px] font-bold uppercase tracking-[0.1em] text-[#D2FF00]">
                {user.role}
              </span>
              <button
                type="button"
                onClick={signOut}
                className="px-3 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-[0.08em] text-[#F5F5F0]/80 hover:text-[#D2FF00] transition-colors whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="px-3.5 py-2 rounded-full text-[11px] font-bold uppercase tracking-[0.08em] text-[#F5F5F0]/80 hover:text-[#D2FF00] transition-colors whitespace-nowrap"
            >
              Sign in
            </Link>
          )}

          <Link
            href="/#discover"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#D2FF00] text-[#111111] text-[11px] font-extrabold uppercase tracking-[0.08em] hover:bg-[#F5F5F0] transition-all duration-200 hover:-translate-y-0.5 whitespace-nowrap"
          >
            <span>Find stock</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.5} />
          </Link>
        </div>
      </div>
    </header>
  );
}
