"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, MapPin, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { StockIndicator } from "@/components/StockIndicator";
import { api, formatINR, formatMinutesAgo } from "@/lib/api";

const MapView = dynamic(
  () => import("@/components/MapView").then((mod) => mod.MapView),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[420px] bg-[#0A0B0D] flex items-center justify-center">
        <span className="text-[12px] uppercase tracking-[0.1em] text-[#71717A]">
          Loading Map
        </span>
      </div>
    ),
  }
);

const FILTER_PILLS = [
  "All",
  "Kirana",
  "Sweet Shop",
  "Vegetables",
  "Bakery",
  "Chats & Snacks",
  "Fancy & General",
  "Offers",
] as const;

const QUICK_QUERIES = ["haalu", "mosaru", "jalebi", "tomato", "samosa"];

export default function DiscoverPage() {
  const [inputQuery, setInputQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeFilter, setActiveFilter] = useState<string>("All");
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(inputQuery.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [inputQuery]);

  const queryParams = useMemo(() => {
    const offersOnly = activeFilter === "Offers";
    const category =
      activeFilter !== "All" && activeFilter !== "Offers"
        ? activeFilter
        : undefined;
    return {
      lat: 13.2793,
      lng: 77.6257,
      radius_km: 5,
      q: debouncedQuery,
      category,
      offers_only: offersOnly,
    };
  }, [debouncedQuery, activeFilter]);

  const {
    data: shops = [],
    isLoading,
    isFetching,
    isError,
    error,
  } = useQuery({
    queryKey: ["nearby-shops", queryParams],
    queryFn: () => api.getNearbyShops(queryParams),
  });

  return (
    <div className="min-h-[calc(100vh-62px)] flex flex-col">
      {/* Frosted Obsidian Search Header */}
      <section className="border-b border-white/[0.08] bg-[#050507]/60 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-6">
          <div className="flex flex-col gap-4">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-col sm:flex-row sm:items-end justify-between gap-2"
            >
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Chapparakallu, Devanahalli 562110 · 5 km PostGIS Index
                </p>
                <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#F4F4F5] mt-1">
                  Find essentials in stock nearby
                </h1>
              </div>

              <div className="flex items-center gap-2 text-[12px] text-[#A1A1AA] tabular-nums">
                <MapPin className="w-3.5 h-3.5 text-emerald-400" strokeWidth={1.6} />
                <span>
                  {isFetching ? "Querying Supabase..." : `${shops.length} shops indexed`}
                </span>
              </div>
            </motion.div>

            {/* Dark Frosted Search Input */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.05, ease: [0.22, 1, 0.36, 1] }}
              className="relative max-w-3xl"
            >
              <Search
                className="w-4 h-4 text-[#A1A1AA] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.6}
              />
              <input
                type="text"
                value={inputQuery}
                onChange={(e) => setInputQuery(e.target.value)}
                placeholder="Search milk, haalu, doodh, curd, mosaru, jalebi, tomato..."
                aria-label="Search nearby products"
                className="w-full h-12 pl-11 pr-10 rounded-full bg-[#0A0B0D]/90 text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] border border-white/[0.10] focus:bg-[#111216] focus:border-white/30 focus:outline-none transition-all duration-150"
              />
              {inputQuery && (
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.92 }}
                  onClick={() => setInputQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </motion.button>
              )}
            </motion.div>

            {/* Filter Pills + Quick Multilingual Hints + Mobile List|Map Switcher */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.28, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
              className="flex flex-wrap items-center justify-between gap-3"
            >
              <div className="flex flex-wrap items-center gap-2">
                {FILTER_PILLS.map((pill) => {
                  const active = activeFilter === pill;
                  return (
                    <motion.button
                      key={pill}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setActiveFilter(pill)}
                      className={`px-3.5 py-1.5 rounded-full text-[12px] font-medium transition-colors duration-150 border ${
                        active
                          ? "bg-[#F4F4F5] text-[#050507] border-[#F4F4F5]"
                          : "bg-[#111216]/80 text-[#A1A1AA] border-white/[0.08] hover:border-white/[0.18] hover:text-[#F4F4F5]"
                      }`}
                    >
                      {pill}
                    </motion.button>
                  );
                })}

                <span className="hidden md:inline-block text-white/15 mx-1">|</span>
                <span className="hidden md:inline-flex items-center gap-2 text-[12px] text-[#71717A]">
                  <span>Try:</span>
                  {QUICK_QUERIES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => setInputQuery(q)}
                      className="text-[#A1A1AA] hover:text-[#F4F4F5] underline underline-offset-4 decoration-white/15 hover:decoration-white transition-colors"
                    >
                      {q}
                    </button>
                  ))}
                </span>
              </div>

              {/* Mobile List | Map Switcher with Spring layoutId */}
              <div className="lg:hidden inline-flex items-center bg-[#0A0B0D]/90 p-1 rounded-full border border-white/[0.10]">
                {(["list", "map"] as const).map((view) => {
                  const isActive = mobileView === view;
                  return (
                    <motion.button
                      key={view}
                      type="button"
                      whileTap={{ scale: 0.96 }}
                      onClick={() => setMobileView(view)}
                      className={`relative px-4 py-1 rounded-full text-[12px] font-medium capitalize transition-colors ${
                        isActive ? "text-[#050507]" : "text-[#A1A1AA]"
                      }`}
                    >
                      {isActive && (
                        <motion.span
                          layoutId="mobile-view-pill"
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute inset-0 rounded-full bg-[#F4F4F5]"
                        />
                      )}
                      <span className="relative z-10">{view}</span>
                    </motion.button>
                  );
                })}
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 60 / 40 Split View */}
      <div className="flex-1 max-w-[1440px] w-full mx-auto grid grid-cols-1 lg:grid-cols-[3fr_2fr]">
        {/* Left: Glassmorphic Shop Cards */}
        <div
          className={`border-r border-white/[0.08] p-4 sm:p-6 space-y-4 ${
            mobileView === "map" ? "hidden lg:block" : "block"
          }`}
        >
          <AnimatePresence mode="wait">
            {isError ? (
              <motion.div
                key="error"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-rose-500/25 p-8"
              >
                <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-rose-300">
                  Database Connection Error
                </p>
                <p className="text-[15px] text-[#F4F4F5] mt-2">
                  {(error as Error).message}
                </p>
              </motion.div>
            ) : isLoading ? (
              <motion.div
                key="loading"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="space-y-4"
              >
                {[1, 2, 3, 4].map((n) => (
                  <div
                    key={n}
                    className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-6 animate-pulse"
                  >
                    <div className="h-3 w-36 bg-white/[0.06] rounded" />
                    <div className="h-5 w-64 bg-white/[0.06] rounded mt-3" />
                    <div className="h-4 w-80 bg-white/[0.06] rounded mt-2" />
                  </div>
                ))}
              </motion.div>
            ) : shops.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-8 sm:p-12 text-center"
              >
                <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                  Zero Results Logged
                </p>
                <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-2">
                  No nearby shops currently stock &ldquo;{debouncedQuery || activeFilter}&rdquo;
                </h2>
                <p className="text-[14px] text-[#A1A1AA] mt-2 max-w-md mx-auto">
                  This search has been recorded in Supabase for local unmet demand analytics.
                </p>
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => {
                    setInputQuery("");
                    setActiveFilter("All");
                  }}
                  className="mt-5 px-5 py-2 rounded-full bg-[#F4F4F5] text-[#050507] text-[13px] font-semibold hover:bg-white transition-colors"
                >
                  Reset filters
                </motion.button>
              </motion.div>
            ) : (
              <motion.div key="list" className="space-y-4">
                {shops.map((shop, idx) => {
                  const isSelected = shop.id === selectedShopId;
                  return (
                    <motion.article
                      key={shop.id}
                      initial={{ opacity: 0, y: 12 }}
                      animate={{ opacity: 1, y: 0 }}
                      whileHover={{ y: -2 }}
                      transition={{
                        duration: 0.24,
                        delay: Math.min(idx * 0.04, 0.2),
                        ease: [0.22, 1, 0.36, 1],
                      }}
                      onMouseEnter={() => setSelectedShopId(shop.id)}
                      onClick={() => setSelectedShopId(shop.id)}
                      className={`rounded-2xl p-5 sm:p-6 bg-[#111216]/80 backdrop-blur-xl border transition-colors duration-150 cursor-pointer ${
                        isSelected
                          ? "border-white/[0.22]"
                          : "border-white/[0.08] hover:border-white/[0.18]"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                              {shop.category}
                            </span>
                            {shop.is_verified && (
                              <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 font-medium">
                                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                                Verified
                              </span>
                            )}
                            <span className="text-white/15">|</span>
                            <span className="text-[12px] text-[#A1A1AA] tabular-nums">
                              {shop.distance_km !== null
                                ? `${shop.distance_km.toFixed(2)} km`
                                : "Nearby"}
                            </span>
                            <span className="px-2 py-0.5 rounded-full bg-[#0A0B0D]/90 border border-white/[0.10] text-[11px] text-[#F4F4F5] tabular-nums">
                              Reliability {shop.reliability_score.toFixed(1)}
                            </span>
                          </div>

                          <Link href={`/shop/${shop.id}`} className="block mt-1.5 group">
                            <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[#F4F4F5] group-hover:underline underline-offset-4">
                              {shop.name}
                            </h2>
                          </Link>
                          <p className="text-[13px] text-[#A1A1AA] mt-0.5">
                            Owner: {shop.owner_name} · {shop.address}
                          </p>
                        </div>

                        <div className="shrink-0 flex flex-col items-end gap-2">
                          <StockIndicator status={shop.primary_status} />
                          <Link
                            href={`/shop/${shop.id}`}
                            className="text-[12px] font-medium text-[#F4F4F5] hover:text-[#A1A1AA] transition-colors"
                          >
                            View {shop.products_count} items &rarr;
                          </Link>
                        </div>
                      </div>

                      {/* Matched / Featured Products Spec Strip */}
                      {shop.matched_products.length > 0 && (
                        <div className="mt-4 pt-2 border-t border-white/[0.08] divide-y divide-white/[0.06]">
                          {shop.matched_products.map((prod) => (
                            <div
                              key={prod.id}
                              className="py-2.5 flex items-center justify-between gap-3 text-[13px]"
                            >
                              <div className="min-w-0 flex items-center gap-2.5">
                                <span className="font-medium text-[#F4F4F5] truncate">
                                  {prod.name}
                                </span>
                                {prod.is_festival_special && (
                                  <span className="text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300 shrink-0">
                                    Special
                                  </span>
                                )}
                              </div>

                              <div className="flex items-center gap-3 shrink-0 tabular-nums">
                                <span className="text-[#F4F4F5] font-medium">
                                  {prod.offer_price !== null ? (
                                    <>
                                      <span className="text-emerald-300">
                                        {formatINR(prod.offer_price)}
                                      </span>{" "}
                                      <span className="line-through text-[#71717A] font-normal">
                                        {formatINR(prod.mrp)}
                                      </span>
                                    </>
                                  ) : (
                                    formatINR(prod.mrp)
                                  )}
                                </span>
                                <span className="hidden sm:inline text-[11px] text-[#71717A]">
                                  {formatMinutesAgo(prod.minutes_since_update)}
                                </span>
                                <StockIndicator status={prod.effective_status} compact />
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.article>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Sticky Dark Monochrome Map */}
        <div
          className={`lg:sticky lg:top-[62px] lg:h-[calc(100vh-62px)] ${
            mobileView === "list" ? "hidden lg:block" : "block h-[70vh]"
          }`}
        >
          <MapView
            shops={shops}
            selectedShopId={selectedShopId}
            onSelectShop={(id) => setSelectedShopId(id)}
          />
        </div>
      </div>
    </div>
  );
}
