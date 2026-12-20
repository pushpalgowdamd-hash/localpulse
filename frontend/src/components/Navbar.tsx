"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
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
    <header className="sticky top-0 z-40 h-[72px] bg-[#FFCC29] border-b-[2px] border-[#18132B]">
      <div className="max-w-[1360px] mx-auto h-full px-4 sm:px-8 flex items-center justify-between gap-4">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 font-display text-[22px] sm:text-[24px] font-extrabold tracking-[-0.04em] text-[#18132B] whitespace-nowrap"
        >
          <span>localpulse</span>
          <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#FF5A36] border-[1.5px] border-[#18132B] translate-y-[2px]" />
        </Link>

        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-1 bg-[#FFF8EB] border-[1.5px] border-[#18132B] shadow-[2px_2px_0px_#18132B] rounded-full p-1"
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
                className={`px-4 py-1.5 rounded-full text-[13px] font-bold transition-colors ${
                  active
                    ? "bg-[#18132B] text-white"
                    : "text-[#18132B] hover:bg-[#FFCC29]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 shrink-0">
          {user ? (
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-full bg-[#FFF8EB] border-[1.5px] border-[#18132B] text-[11px] font-bold text-[#18132B] capitalize">
                {user.role}
              </span>
              <button
                type="button"
                onClick={signOut}
                className="px-3 py-1.5 rounded-full text-[13px] font-bold text-[#18132B] hover:underline underline-offset-4 whitespace-nowrap"
              >
                Sign out
              </button>
            </div>
          ) : (
            <Link
              href="/auth"
              className="px-3.5 py-2 rounded-full text-[13px] font-bold text-[#18132B] hover:underline underline-offset-4 whitespace-nowrap"
            >
              Sign in
            </Link>
          )}

          <Link
            href="/#discover"
            className="lp-btn inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#18132B] text-white text-[13px] font-bold hover:bg-[#2B50EC] whitespace-nowrap"
          >
            <span>Find stock</span>
            <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.3} />
          </Link>
        </div>
      </div>
    </header>
  );
}
