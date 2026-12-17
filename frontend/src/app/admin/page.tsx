"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { CheckCircle2, Database } from "lucide-react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StockIndicator } from "@/components/StockIndicator";
import { api } from "@/lib/api";

function AdminPortalContent() {
  const queryClient = useQueryClient();

  const { data, isLoading, isError, error } = useQuery({
    queryKey: ["admin-overview"],
    queryFn: api.getAdminOverview,
  });

  const { data: dbHealth, isError: dbHealthError } = useQuery({
    queryKey: ["db-health"],
    queryFn: api.getDbHealth,
  });

  const verifyMutation = useMutation({
    mutationFn: ({ shopId, isVerified }: { shopId: string; isVerified: boolean }) =>
      api.toggleShopVerify(shopId, isVerified),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
    },
  });

  const resolveMutation = useMutation({
    mutationFn: ({
      reportId,
      status,
    }: {
      reportId: string;
      status: "VERIFIED" | "DISMISSED";
    }) => api.resolveStockReport(reportId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
    },
  });

  return (
    <div className="min-h-[calc(100vh-62px)]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8 sm:py-10">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6"
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              Platform Moderation &amp; Trust Layer
            </p>
            <h1 className="text-[28px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#F4F4F5] mt-1">
              Admin Portal
            </h1>
          </div>

          {/* Live PostgreSQL / PostGIS Health Strip */}
          <div className="rounded-full border border-white/[0.10] bg-[#111216]/80 backdrop-blur-xl px-4 py-2 flex flex-wrap items-center gap-3 text-[12px]">
            <div className="inline-flex items-center gap-2 font-medium text-[#F4F4F5]">
              <Database
                className={`w-3.5 h-3.5 ${dbHealthError ? "text-rose-300" : "text-emerald-400"}`}
                strokeWidth={1.6}
              />
              <span>
                {dbHealthError
                  ? "PostgreSQL Disconnected"
                  : dbHealth
                  ? `PostgreSQL / PostGIS ${dbHealth.postgis_version || ""} Connected`
                  : "Checking PostgreSQL / PostGIS..."}
              </span>
            </div>
            {dbHealth && (
              <span className="text-[#A1A1AA] tabular-nums">
                Shops {dbHealth.table_counts.shops} · Products {dbHealth.table_counts.products} · Searches {dbHealth.table_counts.search_logs} · WA Logs {dbHealth.table_counts.whatsapp_update_logs}
              </span>
            )}
          </div>
        </motion.div>

        {isError && (
          <div className="mb-6 rounded-xl p-4 border border-rose-500/25 bg-rose-500/10 text-[13px] text-rose-300">
            {(error as Error).message}
          </div>
        )}

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              Total Shops
            </p>
            <p className="text-[30px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-1">
              {data?.stats.total_shops ?? "—"}
            </p>
          </div>
          <div className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-emerald-300">
              Verified Merchants
            </p>
            <p className="text-[30px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-1">
              {data?.stats.verified_shops ?? "—"}
            </p>
          </div>
          <div className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-amber-300">
              Pending Reports
            </p>
            <p className="text-[30px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-1">
              {data?.stats.pending_reports ?? "—"}
            </p>
          </div>
          <div className="rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-5">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              Indexed SKUs
            </p>
            <p className="text-[30px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-1">
              {data?.stats.total_products ?? "—"}
            </p>
          </div>
        </div>

        {/* Customer Stock Reports Moderation */}
        <section className="mt-8 rounded-2xl border border-white/[0.08] bg-[#111216]/80 backdrop-blur-xl overflow-hidden">
          <div className="p-6 border-b border-white/[0.08]">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              Crowdsourced Trust Verification
            </p>
            <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
              Customer Stock Reports
            </h2>
          </div>

          {isLoading ? (
            <div className="p-6 text-[13px] text-[#A1A1AA]">Loading reports...</div>
          ) : !data || data.reports.length === 0 ? (
            <div className="p-6 text-[13px] text-[#A1A1AA]">
              No customer stock reports submitted yet.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-white/[0.08] bg-[#0A0B0D]/90 text-[11px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                    <th className="py-3 px-3 sm:px-6 font-medium">Shop &amp; Product</th>
                    <th className="py-3 px-2 sm:px-4 font-medium">Reported</th>
                    <th className="py-3 px-3 md:px-4 font-medium hidden md:table-cell">GPS</th>
                    <th className="py-3 px-2 sm:px-4 font-medium">Status</th>
                    <th className="py-3 px-3 sm:px-6 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.08] text-[13px]">
                  {data.reports.map((report) => (
                    <tr key={report.id} className="hover:bg-white/[0.025]">
                      <td className="py-4 px-3 sm:px-6">
                        <p className="font-medium text-[#F4F4F5]">
                          {report.product_name}
                        </p>
                        <p className="text-[12px] text-[#A1A1AA] mt-0.5">
                          {report.shop_name}
                        </p>
                      </td>
                      <td className="py-4 px-2 sm:px-4">
                        <StockIndicator status={report.reported_status} compact />
                      </td>
                      <td className="py-4 px-3 md:px-4 tabular-nums text-[#A1A1AA] hidden md:table-cell whitespace-nowrap">
                        {report.distance_meters.toFixed(1)} m
                      </td>
                      <td className="py-4 px-2 sm:px-4">
                        <span className="text-[11px] uppercase tracking-[0.08em] font-medium px-2.5 py-1 rounded-full border border-white/[0.10] bg-[#0A0B0D]/90 text-[#F4F4F5]">
                          {report.status}
                        </span>
                      </td>
                      <td className="py-4 px-3 sm:px-6 text-right">
                        <div className="inline-flex items-center gap-2">
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={
                              report.status === "VERIFIED" || resolveMutation.isPending
                            }
                            onClick={() =>
                              resolveMutation.mutate({
                                reportId: report.id,
                                status: "VERIFIED",
                              })
                            }
                            className="px-3.5 py-1.5 rounded-full bg-emerald-500 text-[#050507] text-[12px] font-semibold hover:bg-emerald-400 transition-colors disabled:opacity-35"
                          >
                            Approve
                          </motion.button>
                          <motion.button
                            type="button"
                            whileTap={{ scale: 0.96 }}
                            disabled={
                              report.status === "DISMISSED" || resolveMutation.isPending
                            }
                            onClick={() =>
                              resolveMutation.mutate({
                                reportId: report.id,
                                status: "DISMISSED",
                              })
                            }
                            className="px-3.5 py-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-300 text-[12px] font-medium hover:bg-rose-500/20 transition-colors disabled:opacity-35"
                          >
                            Dismiss
                          </motion.button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Shop Verification Directory */}
        <section className="mt-8 rounded-2xl border border-white/[0.08] bg-[#111216]/80 backdrop-blur-xl overflow-hidden">
          <div className="p-6 border-b border-white/[0.08]">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              Merchant Onboarding
            </p>
            <h2 className="text-[18px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
              Shop Verification Directory
            </h2>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/[0.08] bg-[#0A0B0D]/90 text-[11px] uppercase tracking-[0.1em] text-[#A1A1AA]">
                  <th className="py-3 px-4 sm:px-6 font-medium">Shop &amp; Owner</th>
                  <th className="py-3 px-3 sm:px-4 font-medium">Category</th>
                  <th className="py-3 px-3 sm:px-4 font-medium">Reliability</th>
                  <th className="py-3 px-3 sm:px-4 font-medium">Status</th>
                  <th className="py-3 px-4 sm:px-6 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.08] text-[13px]">
                {(data?.shops || []).map((shop) => (
                  <tr key={shop.id} className="hover:bg-white/[0.025]">
                    <td className="py-4 px-4 sm:px-6">
                      <p className="font-medium text-[#F4F4F5]">{shop.name}</p>
                      <p className="text-[12px] text-[#A1A1AA] mt-0.5">
                        Owner: {shop.owner_name} · {shop.address}
                      </p>
                    </td>
                    <td className="py-4 px-3 sm:px-4 text-[#A1A1AA]">{shop.category}</td>
                    <td className="py-4 px-3 sm:px-4 tabular-nums font-medium text-[#F4F4F5]">
                      {shop.reliability_score.toFixed(1)}
                    </td>
                    <td className="py-4 px-3 sm:px-4">
                      {shop.is_verified ? (
                        <span className="inline-flex items-center gap-1 text-[12px] font-medium text-emerald-300">
                          <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                          Verified
                        </span>
                      ) : (
                        <span className="text-[12px] text-[#A1A1AA]">Unverified</span>
                      )}
                    </td>
                    <td className="py-4 px-4 sm:px-6 text-right">
                      {shop.is_verified ? (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() =>
                            verifyMutation.mutate({
                              shopId: shop.id,
                              isVerified: false,
                            })
                          }
                          className="px-4 py-1.5 rounded-full border border-rose-500/30 bg-rose-500/10 text-rose-300 text-[12px] font-medium hover:bg-rose-500/20 transition-colors"
                        >
                          Revoke
                        </motion.button>
                      ) : (
                        <motion.button
                          type="button"
                          whileTap={{ scale: 0.96 }}
                          onClick={() =>
                            verifyMutation.mutate({
                              shopId: shop.id,
                              isVerified: true,
                            })
                          }
                          className="px-4 py-1.5 rounded-full bg-emerald-500 text-[#050507] text-[12px] font-semibold hover:bg-emerald-400 transition-colors"
                        >
                          Approve
                        </motion.button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </div>
  );
}

export default function AdminPortalPage() {
  return (
    <ProtectedRoute allowedRoles={["admin"]}>
      <AdminPortalContent />
    </ProtectedRoute>
  );
}
