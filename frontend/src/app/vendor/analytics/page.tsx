"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { ArrowLeft, Eye, ShieldCheck, Store, TrendingDown } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { CountUpNumber } from "@/components/CountUpNumber";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StockIndicator } from "@/components/StockIndicator";
import { useAuth } from "@/contexts/AuthContext";
import { api, formatMinutesAgo } from "@/lib/api";

function VendorAnalyticsContent() {
  const { user } = useAuth();
  const shopId = user?.shop_id || "";

  const {
    data: analytics,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["vendor-analytics", shopId],
    queryFn: () => api.getVendorAnalytics(shopId, 3),
    enabled: Boolean(shopId),
  });

  return (
    <div className="min-h-[calc(100vh-62px)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {/* Scoped Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6"
        >
          <div>
            <Link
              href="/vendor"
              className="inline-flex items-center gap-1.5 text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.6} />
              Back to Stock Console
            </Link>
            <div className="flex items-center gap-2 mt-4">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                Hyperlocal ML Demand Intelligence · 3 km Radius
              </p>
              {analytics?.has_seed_data && (
                <span className="text-[10px] uppercase tracking-[0.08em] px-2 py-0.5 rounded-full border border-white/[0.12] bg-[#0A0B0D]/90 text-[#A1A1AA]">
                  Demo seed
                </span>
              )}
            </div>
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#F4F4F5] mt-1">
              Market Analytics
            </h1>
          </div>

          <div className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#111216]/80 border border-white/[0.10] text-[14px] font-medium text-[#F4F4F5]">
            <Store className="w-4 h-4 text-emerald-300" strokeWidth={1.6} />
            <span>{analytics?.shop_name || "Your Shop"}</span>
          </div>
        </motion.div>

        {isError && (
          <div className="mb-6 rounded-xl p-4 border border-rose-500/25 bg-rose-500/10 text-[13px] text-rose-300">
            {(error as Error).message}
          </div>
        )}

        {/* Animated Count-Up KPI Glass Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.04 }}
            className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] hover:border-white/[0.18] transition-colors p-6"
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                Profile Views
              </p>
              <div className="w-8 h-8 rounded-lg bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-300">
                <Eye className="w-4 h-4" strokeWidth={1.6} />
              </div>
            </div>
            <p className="text-[36px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-3">
              {isLoading ? "—" : <CountUpNumber value={analytics?.profile_views ?? 0} />}
            </p>
            <p className="text-[12px] text-[#71717A] mt-1">
              Customer inventory inspections
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.08 }}
            className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] hover:border-white/[0.18] transition-colors p-6"
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                Reliability Index
              </p>
              <div className="w-8 h-8 rounded-lg bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-300">
                <ShieldCheck className="w-4 h-4" strokeWidth={1.6} />
              </div>
            </div>
            <p className="text-[36px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-3">
              {isLoading ? (
                "—"
              ) : (
                <CountUpNumber value={analytics?.reliability_score ?? 0} decimals={1} />
              )}
              <span className="text-[16px] font-normal text-[#A1A1AA]"> / 100</span>
            </p>
            <p className="text-[12px] text-[#71717A] mt-1">
              Bayesian accuracy + TTL decay score
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25, delay: 0.12 }}
            className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] hover:border-white/[0.18] transition-colors p-6"
          >
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                Missed Demand (3 km)
              </p>
              <div className="w-8 h-8 rounded-lg bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-300">
                <TrendingDown className="w-4 h-4" strokeWidth={1.6} />
              </div>
            </div>
            <p className="text-[36px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-3">
              {isLoading ? "—" : <CountUpNumber value={analytics?.missed_demand_count ?? 0} />}
            </p>
            <p className="text-[12px] text-[#71717A] mt-1">
              Zero-result searches clustered via DBSCAN
            </p>
          </motion.div>
        </div>

        {/* Main Grid: Recharts Search Volume + DBSCAN Unmet Demand */}
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6">
          <section className="lg:col-span-7 rounded-2xl border border-white/[0.08] bg-[#111216]/80 backdrop-blur-xl p-6">
            <div className="flex items-center justify-between pb-4 border-b border-white/[0.08]">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                  7-Day Rolling Trend Detection
                </p>
                <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
                  Top Local Searches
                </h2>
              </div>
              <span className="text-[11px] uppercase tracking-[0.08em] text-[#A1A1AA]">
                Within 3 km
              </span>
            </div>

            <div className="h-[280px] mt-6">
              {analytics && analytics.top_local_searches.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.top_local_searches}
                    margin={{ top: 8, right: 8, left: -20, bottom: 8 }}
                  >
                    <CartesianGrid
                      stroke="rgba(255,255,255,0.06)"
                      strokeDasharray="0"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="term"
                      interval={0}
                      tickFormatter={(v: string) =>
                        v.length > 10 ? `${v.slice(0, 9)}…` : v
                      }
                      tick={{ fill: "#A1A1AA", fontSize: 10 }}
                      axisLine={{ stroke: "rgba(255,255,255,0.1)" }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#A1A1AA", fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,255,255,0.04)" }}
                      contentStyle={{
                        backgroundColor: "#111216",
                        border: "1px solid rgba(255,255,255,0.14)",
                        borderRadius: "12px",
                        color: "#F4F4F5",
                        fontSize: "12px",
                      }}
                      labelStyle={{ color: "#F4F4F5", fontWeight: 600 }}
                      itemStyle={{ color: "#10B981" }}
                    />
                    <Bar
                      dataKey="count"
                      name="Searches (7d)"
                      fill="#10B981"
                      radius={[4, 4, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex flex-col items-center justify-center text-center px-4">
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                    Awaiting Search Volume
                  </p>
                  <p className="text-[13px] text-[#71717A] mt-1.5 max-w-sm">
                    No customer searches have been logged within 3 km yet. Search terms on Discover populate this chart live in Supabase.
                  </p>
                </div>
              )}
            </div>

            {analytics && analytics.top_local_searches.length > 0 && (
              <div className="mt-4 pt-4 border-t border-white/[0.08] grid grid-cols-2 sm:grid-cols-4 gap-3">
                {analytics.top_local_searches.slice(0, 4).map((item) => (
                  <div
                    key={item.term}
                    className="rounded-xl bg-[#0A0B0D]/90 border border-white/[0.08] px-3 py-2"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <p className="text-[12px] font-medium text-[#F4F4F5] truncate">
                        {item.term}
                      </p>
                      {item.is_seed_data && (
                        <span className="text-[9px] uppercase text-[#71717A]">Seed</span>
                      )}
                    </div>
                    <p className="text-[12px] text-[#A1A1AA] tabular-nums mt-0.5">
                      {item.count} searches ·{" "}
                      <span className="text-amber-300 font-medium">
                        {item.trend_pct >= 0 ? `+${item.trend_pct}%` : `${item.trend_pct}%`}
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="lg:col-span-5 rounded-2xl border border-white/[0.08] bg-[#111216]/80 backdrop-blur-xl p-6">
            <div className="pb-4 border-b border-white/[0.08]">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                DBSCAN Cosine Clustering
              </p>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
                Unmet Demand
              </h2>
            </div>

            <div className="divide-y divide-white/[0.08] mt-2">
              {analytics && analytics.unmet_demand_clusters.length > 0 ? (
                analytics.unmet_demand_clusters.map((cluster) => (
                  <div key={cluster.cluster_id} className="py-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[15px] font-medium text-[#F4F4F5]">
                        {cluster.cluster_label}
                      </p>
                      <span className="px-2.5 py-0.5 rounded-full border border-rose-500/25 bg-rose-500/10 text-[12px] font-medium text-rose-300 tabular-nums">
                        {cluster.search_count} searches
                      </span>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {cluster.sample_queries.map((q) => (
                        <span
                          key={q}
                          className="text-[11px] text-[#A1A1AA] border border-white/[0.10] bg-[#0A0B0D]/90 px-2 py-0.5 rounded-full"
                        >
                          {q}
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              ) : (
                <div className="py-8 text-[13px] text-[#A1A1AA]">
                  Awaiting search volume. Repeated zero-result customer queries within 3 km will cluster here automatically.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Stock-Out Impact Section */}
        <section className="mt-6 rounded-2xl border border-white/[0.08] bg-[#111216]/80 backdrop-blur-xl overflow-hidden">
          <div className="p-6 border-b border-white/[0.08] flex items-center justify-between">
            <div>
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-rose-300">
                Inventory Gaps
              </p>
              <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
                Stock-Out &amp; Expired Item Impact
              </h2>
            </div>
            <Link
              href="/vendor"
              className="px-4 py-2 rounded-full bg-[#F4F4F5] text-[#050507] text-[12px] font-semibold hover:bg-white transition-colors"
            >
              Update Stock
            </Link>
          </div>

          {analytics && analytics.stock_out_impact.length > 0 ? (
            <div className="divide-y divide-white/[0.08]">
              {analytics.stock_out_impact.map((item) => (
                <div
                  key={item.product_id}
                  className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-white/[0.025] transition-colors"
                >
                  <div>
                    <p className="text-[15px] font-medium text-[#F4F4F5]">
                      {item.product_name}
                    </p>
                    <p className="text-[12px] text-[#71717A] tabular-nums mt-0.5">
                      Last updated {formatMinutesAgo(item.minutes_since_update)}
                    </p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-[13px] text-[#A1A1AA] tabular-nums">
                      Est. missed searches:{" "}
                      <strong className="text-rose-300">
                        {item.estimated_missed_searches}
                      </strong>
                    </span>
                    <StockIndicator status={item.effective_status} />
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="p-6 text-[13px] text-[#A1A1AA]">
              All catalog items for this shop are currently confirmed in stock or low stock.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export default function VendorAnalyticsPage() {
  return (
    <ProtectedRoute allowedRoles={["vendor"]}>
      <VendorAnalyticsContent />
    </ProtectedRoute>
  );
}
