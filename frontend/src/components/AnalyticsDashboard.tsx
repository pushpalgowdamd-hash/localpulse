"use client";

import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Eye,
  Lightbulb,
  MapPin,
  ShieldCheck,
  Store,
  TrendingDown,
} from "lucide-react";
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

function AnalyticsContent() {
  const { user } = useAuth();
  const shopId = user?.shop_id || "";

  const { data: analytics, isLoading, isError, error } = useQuery({
    queryKey: ["vendor-analytics", shopId],
    queryFn: () => api.getVendorAnalytics(shopId, 3),
    enabled: Boolean(shopId),
  });

  if (!shopId) {
    return (
      <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] px-4 py-12">
        <div className="max-w-3xl mx-auto lp-panel rounded-2xl p-8 text-center">
          <h1 className="font-display text-[22px] font-extrabold text-[#18132B]">
            Link a shop to unlock analytics
          </h1>
          <Link
            href="/vendor/register"
            className="lp-btn mt-4 inline-flex px-5 py-2.5 rounded-lg bg-[#2B50EC] text-white text-[13px] font-bold"
          >
            Register your shop
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] text-[#18132B]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <Link
              href="/vendor"
              className="lp-btn inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[12px] font-bold text-[#18132B] hover:bg-[#FFCC29]"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={2.2} />
              Back to Stock Console
            </Link>
            <h1 className="font-display text-[28px] sm:text-[32px] font-extrabold tracking-[-0.02em] text-[#18132B] mt-3">
              Market Analytics
            </h1>
            <div className="flex items-center gap-2 flex-wrap mt-1 text-[12px] font-semibold text-[#18132B]/65 tabular-nums">
              <MapPin className="w-3.5 h-3.5 text-[#2B50EC]" strokeWidth={2.2} />
              <span>
                {analytics?.radius_km ?? 3} km PostGIS radius centered on{" "}
                {analytics?.shop_lat !== undefined && analytics?.shop_lng !== undefined
                  ? `${analytics.shop_lat.toFixed(4)}, ${analytics.shop_lng.toFixed(4)}`
                  : "your shop pin"}
              </span>
              {analytics?.has_seed_data && (
                <span className="px-2 py-0.5 rounded bg-[#FFCC29]/50 border border-[#18132B]/40 text-[10px] font-bold uppercase text-[#18132B]">
                  Includes demo seed
                </span>
              )}
            </div>
          </div>

          <div className="lp-panel inline-flex items-center gap-2 h-10 px-3.5 rounded-lg text-[13px] font-bold text-[#18132B]">
            <Store className="w-4 h-4 text-[#10B981]" strokeWidth={2.2} />
            <span>{analytics?.shop_name || "Your Shop"}</span>
          </div>
        </div>

        {isError && (
          <div className="mb-5 lp-panel rounded-xl p-4 bg-[#FEE2E2] text-[13px] font-bold text-[#B91C1C]">
            {(error as Error).message}
          </div>
        )}

        {/* Compact Cached Vendor Action Hint */}
        {analytics?.action_hint && (
          <div className="mb-6 lp-panel rounded-xl p-4 bg-[#FFFBEB] flex items-start gap-3">
            <div className="w-8 h-8 rounded-lg bg-[#FFCC29] border-[1.5px] border-[#18132B] flex items-center justify-center shrink-0">
              <Lightbulb className="w-4 h-4 text-[#18132B]" strokeWidth={2.2} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]">
                  Vendor Action Hint
                </span>
                <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-white border border-[#18132B]/30 text-[#18132B]/65">
                  Cached · {analytics.ai_source || "gemini-3.5-flash-lite"}
                </span>
              </div>
              <p className="text-[14px] font-semibold text-[#18132B] mt-0.5">
                {analytics.action_hint}
              </p>
            </div>
          </div>
        )}

        {/* High-Contrast White KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="lp-panel rounded-xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65">
                Profile Views
              </p>
              <Eye className="w-4 h-4 text-[#2B50EC]" strokeWidth={2.2} />
            </div>
            <p className="font-display text-[36px] font-extrabold text-[#18132B] tabular-nums mt-2">
              {isLoading ? "—" : <CountUpNumber value={analytics?.profile_views ?? 0} />}
            </p>
            <p className="text-[12px] font-medium text-[#18132B]/60 mt-1">
              Live customer inventory inspections
            </p>
          </div>

          <div className="lp-panel rounded-xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65">
                Reliability Index
              </p>
              <ShieldCheck className="w-4 h-4 text-[#10B981]" strokeWidth={2.2} />
            </div>
            <p className="font-display text-[36px] font-extrabold text-[#18132B] tabular-nums mt-2">
              {isLoading ? (
                "—"
              ) : (
                <CountUpNumber value={analytics?.reliability_score ?? 0} decimals={1} />
              )}
              <span className="text-[16px] font-semibold text-[#18132B]/55"> / 100</span>
            </p>
            <p className="text-[12px] font-medium text-[#18132B]/60 mt-1">
              {analytics?.reliability_explanation || "Gemini Trust & Freshness Score"}
            </p>
          </div>

          <div className="lp-panel rounded-xl p-5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/65">
                Missed Demand (3 km)
              </p>
              <TrendingDown className="w-4 h-4 text-[#FF5A36]" strokeWidth={2.2} />
            </div>
            <p className="font-display text-[36px] font-extrabold text-[#18132B] tabular-nums mt-2">
              {isLoading ? "—" : <CountUpNumber value={analytics?.missed_demand_count ?? 0} />}
            </p>
            <p className="text-[12px] font-medium text-[#18132B]/60 mt-1">
              Gemini Demand Grouping &amp; Trend Insights
            </p>
          </div>
        </div>

        {/* Charts & Unmet Demand Table */}
        <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="lg:col-span-7 lp-panel rounded-xl p-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#18132B]/15">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2B50EC]">
                  7-Day Rolling Trend
                </p>
                <h2 className="font-display text-[18px] font-extrabold text-[#18132B]">
                  Top Local Searches
                </h2>
              </div>
              <span className="text-[11px] font-bold text-[#18132B]/60">
                3 km radius
              </span>
            </div>

            <div className="h-[270px] mt-5">
              {analytics && analytics.top_local_searches.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={analytics.top_local_searches}
                    margin={{ top: 8, right: 8, left: -20, bottom: 8 }}
                  >
                    <CartesianGrid
                      stroke="rgba(24,19,43,0.10)"
                      vertical={false}
                    />
                    <XAxis
                      dataKey="term"
                      interval={0}
                      tickFormatter={(v: string) =>
                        v.length > 10 ? `${v.slice(0, 9)}…` : v
                      }
                      tick={{ fill: "#18132B", fontSize: 11, fontWeight: 600 }}
                      axisLine={{ stroke: "#18132B", strokeWidth: 1.5 }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: "#18132B", fontSize: 11, fontWeight: 600 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      cursor={{ fill: "rgba(255,204,41,0.22)" }}
                      contentStyle={{
                        backgroundColor: "#FFFFFF",
                        border: "1.5px solid #18132B",
                        borderRadius: "8px",
                        boxShadow: "2px 2px 0px #18132B",
                        color: "#18132B",
                        fontSize: "12px",
                        fontWeight: 600,
                      }}
                    />
                    <Bar
                      dataKey="count"
                      name="Searches (7d)"
                      fill="#2B50EC"
                      stroke="#18132B"
                      strokeWidth={1.5}
                      radius={[6, 6, 0, 0]}
                      maxBarSize={42}
                    />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-center text-[13px] font-medium text-[#18132B]/60 px-6">
                  No customer searches logged within 3 km of your shop yet.
                </div>
              )}
            </div>
          </section>

          <section className="lg:col-span-5 lp-panel rounded-xl overflow-hidden flex flex-col">
            <div className="p-5 pb-3 border-b border-[#18132B]/15 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#FF5A36]">
                  Gemini Demand Grouping
                </p>
                <h2 className="font-display text-[18px] font-extrabold text-[#18132B]">
                  Unmet Demand
                </h2>
              </div>
              <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-[#FFF8EB] border border-[#18132B]/40 text-[#18132B]/70">
                {analytics?.ai_source || "gemini-3.5-flash-lite"}
              </span>
            </div>

            <div className="overflow-x-auto flex-1">
              {analytics && analytics.unmet_demand_clusters.length > 0 ? (
                <table className="w-full text-left border-collapse text-[13px]">
                  <thead>
                    <tr className="bg-[#FFF8EB] border-b border-[#18132B]/15 text-[11px] font-bold uppercase tracking-[0.05em] text-[#18132B]/65">
                      <th className="py-2.5 px-4">Cluster</th>
                      <th className="py-2.5 px-4 text-right">Count</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#18132B]/10">
                    {analytics.unmet_demand_clusters.map((cluster) => (
                      <tr key={cluster.cluster_id} className="hover:bg-[#FFF8EB]/50">
                        <td className="py-3 px-4">
                          <p className="font-bold text-[#18132B]">
                            {cluster.cluster_label}
                          </p>
                          <p className="text-[11px] text-[#18132B]/60 mt-0.5">
                            {cluster.sample_queries.join(", ")}
                          </p>
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums">
                          <span className="inline-flex px-2 py-0.5 rounded bg-[#FEE2E2] border border-[#18132B]/35 text-[12px] font-bold text-[#B91C1C]">
                            {cluster.search_count}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : (
                <div className="p-6 text-[13px] font-medium text-[#18132B]/60">
                  Repeated zero-result searches near your shop will cluster here automatically.
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Stock-Out Impact Table */}
        <section className="mt-6 lp-panel rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 bg-[#FFF8EB] border-b-[1.5px] border-[#18132B] flex items-center justify-between flex-wrap gap-2">
            <h2 className="font-display text-[17px] font-extrabold text-[#18132B]">
              Stock-Out &amp; Expired Item Impact
            </h2>
            <Link
              href="/vendor"
              className="lp-btn px-3.5 py-1.5 rounded-lg bg-[#18132B] text-white text-[12px] font-bold hover:bg-[#10B981] hover:text-[#18132B]"
            >
              Update Stock
            </Link>
          </div>
          {analytics && analytics.stock_out_impact.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-[13px]">
                <thead>
                  <tr className="border-b border-[#18132B]/15 text-[11px] font-bold uppercase tracking-[0.05em] text-[#18132B]/60">
                    <th className="py-2.5 px-5">Item</th>
                    <th className="py-2.5 px-4">Last Update</th>
                    <th className="py-2.5 px-4">Est. Missed Searches</th>
                    <th className="py-2.5 px-5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#18132B]/10">
                  {analytics.stock_out_impact.map((item) => (
                    <tr key={item.product_id} className="hover:bg-[#FFF8EB]/50">
                      <td className="py-3.5 px-5 font-bold text-[#18132B]">
                        {item.product_name}
                      </td>
                      <td className="py-3.5 px-4 text-[#18132B]/65 tabular-nums">
                        {formatMinutesAgo(item.minutes_since_update)}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[#FF5A36] tabular-nums">
                        {item.estimated_missed_searches}
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <StockIndicator status={item.effective_status} compact />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="p-5 text-[13px] font-medium text-[#18132B]/60">
              All catalog items are currently confirmed in stock or low stock.
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function AnalyticsDashboard() {
  return (
    <ProtectedRoute allowedRoles={["vendor"]}>
      <AnalyticsContent />
    </ProtectedRoute>
  );
}
