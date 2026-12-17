"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "framer-motion";
import { useAuth } from "@/contexts/AuthContext";

export function Navbar() {
  const pathname = usePathname();
  const { user, signOut } = useAuth();

  const navLinks =
    user?.role === "vendor"
      ? [
          { href: "/", label: "Discover" },
          { href: "/vendor", label: "Vendor" },
          { href: "/vendor/analytics", label: "Analytics" },
        ]
      : user?.role === "admin"
      ? [
          { href: "/", label: "Discover" },
          { href: "/admin", label: "Admin" },
        ]
      : [
          { href: "/", label: "Discover" },
          { href: "/login", label: "Sign In" },
        ];

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/" || pathname.startsWith("/shop/");
    if (href === "/vendor") return pathname === "/vendor";
    return pathname.startsWith(href);
  };

  return (
    <header className="sticky top-0 z-40 h-[62px] bg-[#050507]/75 backdrop-blur-xl border-b border-white/[0.08]">
      <div className="max-w-[1440px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-2.5 group whitespace-nowrap"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-400" />
          </span>
          <span className="text-[13px] font-semibold uppercase tracking-[0.16em] text-[#F4F4F5] group-hover:text-white transition-colors">
            LOCALPULSE
          </span>
        </Link>

        <nav
          className="flex items-center bg-[#0A0B0D]/90 border border-white/[0.10] rounded-full p-1 gap-0.5"
          aria-label="Primary"
        >
          {navLinks.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative px-3.5 sm:px-4 py-1.5 rounded-full text-[12px] sm:text-[13px] font-medium transition-colors duration-150 ${
                  active
                    ? "text-[#050507]"
                    : "text-[#A1A1AA] hover:text-[#F4F4F5]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="navbar-active-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-0 rounded-full bg-[#F4F4F5]"
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}

          {user && (
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              onClick={signOut}
              className="px-3.5 sm:px-4 py-1.5 rounded-full text-[12px] sm:text-[13px] font-medium text-[#A1A1AA] hover:text-rose-300 transition-colors"
            >
              Sign Out
            </motion.button>
          )}
        </nav>
      </div>
    </header>
  );
}
