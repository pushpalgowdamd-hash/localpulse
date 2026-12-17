"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, Check, MessageSquare, Plus, Send, Store, X } from "lucide-react";
import { useState } from "react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StockIndicator } from "@/components/StockIndicator";
import { VendorProductRow } from "@/components/VendorProductRow";
import { useAuth } from "@/contexts/AuthContext";
import { api } from "@/lib/api";
import type { CreateProductPayload, ShopDetail, WhatsappWebhookResponse } from "@/lib/types";

const QUICK_CHIPS = [
  "curd, 2 packets left",
  "samosa out",
  "jalebi in",
  "haalu out",
];

function VendorConsoleContent() {
  const { user } = useAuth();
  const shopId = user?.shop_id || "";
  const queryClient = useQueryClient();

  const [toast, setToast] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [waMessage, setWaMessage] = useState("");
  const [lastWebhookReply, setLastWebhookReply] =
    useState<WhatsappWebhookResponse | null>(null);

  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Dairy");
  const [newMrp, setNewMrp] = useState("");
  const [newOfferPrice, setNewOfferPrice] = useState("");
  const [newIsFestival, setNewIsFestival] = useState(false);
  const [newTtl, setNewTtl] = useState(12);

  const {
    data: shopDetail,
    isLoading: detailLoading,
    isError: detailError,
    error: detailErrObj,
  } = useQuery({
    queryKey: ["vendor-shop-detail", shopId],
    queryFn: () => api.getShopDetail(shopId),
    enabled: Boolean(shopId),
  });

  const { data: waLogs = [], isLoading: logsLoading } = useQuery({
    queryKey: ["whatsapp-logs", shopId],
    queryFn: () => api.getWhatsappLogs(shopId, 8),
    enabled: Boolean(shopId),
  });

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 3200);
  };

  const toggleMutation = useMutation({
    mutationFn: ({
      productId,
      status,
    }: {
      productId: string;
      status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
    }) => api.updateProductStatus(productId, status),
    onMutate: async ({ productId, status }) => {
      await queryClient.cancelQueries({
        queryKey: ["vendor-shop-detail", shopId],
      });
      const previous = queryClient.getQueryData<ShopDetail>([
        "vendor-shop-detail",
        shopId,
      ]);

      if (previous) {
        queryClient.setQueryData<ShopDetail>(
          ["vendor-shop-detail", shopId],
          {
            ...previous,
            products: previous.products.map((p) =>
              p.id === productId
                ? {
                    ...p,
                    stock_status: status,
                    effective_status: status,
                    minutes_since_update: 0,
                    last_updated_at: new Date().toISOString(),
                  }
                : p
            ),
          }
        );
      }

      return { previous };
    },
    onError: (err, _vars, context) => {
      if (context?.previous) {
        queryClient.setQueryData(["vendor-shop-detail", shopId], context.previous);
      }
      showToast((err as Error).message || "Failed to update status.");
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ["vendor-shop-detail", shopId] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
    },
  });

  const confirmAllMutation = useMutation({
    mutationFn: () => api.confirmAllStock(shopId),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["vendor-shop-detail", shopId] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
      showToast(
        `Confirmed ${res.confirmed_count} active products. Reliability: ${res.reliability_score.toFixed(1)}`
      );
    },
  });

  const createProductMutation = useMutation({
    mutationFn: (payload: CreateProductPayload) => api.createProduct(shopId, payload),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["vendor-shop-detail", shopId] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
      setShowAddModal(false);
      setNewName("");
      setNewMrp("");
      setNewOfferPrice("");
      setNewIsFestival(false);
      showToast(`Added "${created.name}" to catalog`);
    },
  });

  const webhookMutation = useMutation({
    mutationFn: (msg: string) =>
      api.sendWhatsappWebhook({
        shop_id: shopId,
        sender_phone: shopDetail?.whatsapp_number,
        message: msg,
      }),
    onSuccess: (res) => {
      setLastWebhookReply(res);
      setWaMessage("");
      queryClient.invalidateQueries({ queryKey: ["vendor-shop-detail", shopId] });
      queryClient.invalidateQueries({ queryKey: ["whatsapp-logs", shopId] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
      if (res.matched) {
        showToast(res.bot_reply);
      }
    },
  });

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const mrpVal = parseFloat(newMrp);
    const offerVal = newOfferPrice.trim() ? parseFloat(newOfferPrice) : null;
    if (!newName.trim() || Number.isNaN(mrpVal) || mrpVal <= 0) return;

    createProductMutation.mutate({
      name: newName.trim(),
      category: newCategory,
      mrp: mrpVal,
      offer_price: offerVal,
      is_festival_special: newIsFestival,
      stock_status: "IN_STOCK",
      ttl_hours: newTtl,
    });
  };

  const products = shopDetail?.products || [];
  const counts = {
    inStock: products.filter((p) => p.effective_status === "IN_STOCK").length,
    lowStock: products.filter((p) => p.effective_status === "LOW_STOCK").length,
    outOfStock: products.filter((p) => p.effective_status === "OUT_OF_STOCK").length,
    unconfirmed: products.filter((p) => p.effective_status === "UNCONFIRMED").length,
  };

  if (detailError) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-12">
        <p className="text-[11px] uppercase tracking-[0.1em] text-rose-300">
          Error Loading Shop
        </p>
        <p className="text-[14px] text-[#F4F4F5] mt-2">
          {(detailErrObj as Error).message}
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-62px)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 sm:py-10">
        {/* Scoped Vendor Header */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6"
        >
          <div>
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              Vendor 1-Tap Stock Console · Scoped Session
            </p>
            <div className="mt-2 flex items-center gap-3 flex-wrap">
              <div className="inline-flex items-center gap-2 h-10 px-4 rounded-xl bg-[#111216]/80 border border-white/[0.10] text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F5]">
                <Store className="w-4 h-4 text-emerald-300" strokeWidth={1.6} />
                <span>
                  {shopDetail
                    ? `${shopDetail.name} (${shopDetail.owner_name})`
                    : "Loading Shop..."}
                </span>
              </div>

              <Link
                href="/vendor/analytics"
                className="inline-flex items-center gap-1.5 h-10 px-4 rounded-full border border-white/[0.10] bg-[#111216]/80 text-[12px] font-medium text-[#F4F4F5] hover:border-white/[0.22] transition-colors"
              >
                <BarChart3 className="w-3.5 h-3.5 text-emerald-300" strokeWidth={1.6} />
                Market Analytics
              </Link>
            </div>
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              disabled={!shopId}
              onClick={() => setShowAddModal(true)}
              className="inline-flex items-center gap-1.5 h-11 px-5 rounded-full border border-white/[0.10] bg-[#111216]/80 text-[13px] font-medium text-[#F4F4F5] hover:border-white/[0.22] transition-colors disabled:opacity-50"
            >
              <Plus className="w-4 h-4" strokeWidth={1.6} />
              Add Item / Offer
            </motion.button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.96 }}
              disabled={!shopId || confirmAllMutation.isPending}
              onClick={() => confirmAllMutation.mutate()}
              className="inline-flex items-center gap-2 h-11 px-6 rounded-full bg-[#F4F4F5] text-[#050507] text-[13px] font-semibold hover:bg-white transition-colors disabled:opacity-50"
            >
              <Check className="w-4 h-4 text-emerald-600" strokeWidth={2} />
              {confirmAllMutation.isPending ? "Confirming..." : "Confirm All Stock"}
            </motion.button>
          </div>
        </motion.div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 md:grid-cols-5 rounded-2xl border border-white/[0.08] divide-y md:divide-y-0 md:divide-x divide-white/[0.08] bg-[#111216]/80 backdrop-blur-xl overflow-hidden">
          <div className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-emerald-300 whitespace-nowrap">
              In Stock
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.02em] text-[#F4F4F5] tabular-nums mt-1">
              {counts.inStock}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-amber-300 whitespace-nowrap">
              Low Stock
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.02em] text-[#F4F4F5] tabular-nums mt-1">
              {counts.lowStock}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-rose-300 whitespace-nowrap">
              Out of Stock
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.02em] text-[#F4F4F5] tabular-nums mt-1">
              {counts.outOfStock}
            </p>
          </div>
          <div className="p-4">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-zinc-300 whitespace-nowrap">
              Unconfirmed
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.02em] text-[#F4F4F5] tabular-nums mt-1">
              {counts.unconfirmed}
            </p>
          </div>
          <div className="p-4 col-span-2 md:col-span-1">
            <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA] whitespace-nowrap">
              Reliability
            </p>
            <p className="text-[24px] font-semibold tracking-[-0.02em] text-[#F4F4F5] tabular-nums mt-1">
              {shopDetail ? shopDetail.reliability_score.toFixed(1) : "—"}
            </p>
          </div>
        </div>

        {/* WhatsApp Quick Update Chat Console */}
        <section className="mt-6 rounded-2xl border border-white/[0.08] bg-[#111216]/80 backdrop-blur-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-white/[0.08] bg-[#0A0B0D]/90 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-emerald-400" strokeWidth={1.6} />
              <span className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[#F4F4F5]">
                WhatsApp Quick Update
              </span>
            </div>
            <span className="text-[11px] text-[#71717A]">
              Live Webhook · RapidFuzz + Quantity Parser
            </span>
          </div>

          <div className="p-5 space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (waMessage.trim() && shopId) {
                  webhookMutation.mutate(waMessage.trim());
                }
              }}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
            >
              <input
                type="text"
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                placeholder='Send stock update (e.g. "curd, 2 packets left", "haalu out")'
                aria-label="WhatsApp quick update message"
                className="flex-1 h-11 px-4 rounded-full bg-[#0A0B0D]/90 border border-white/[0.10] text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
              />
              <motion.button
                type="submit"
                whileTap={{ scale: 0.96 }}
                disabled={!waMessage.trim() || !shopId || webhookMutation.isPending}
                className="h-11 px-5 rounded-full bg-emerald-500 text-[#050507] text-[12px] font-semibold hover:bg-emerald-400 transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={1.8} />
                {webhookMutation.isPending ? "Parsing..." : "Send Update"}
              </motion.button>
            </form>

            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[11px] uppercase tracking-[0.08em] text-[#71717A]">
                Try:
              </span>
              {QUICK_CHIPS.map((chip) => (
                <motion.button
                  key={chip}
                  type="button"
                  whileTap={{ scale: 0.96 }}
                  onClick={() => setWaMessage(chip)}
                  className="px-3 py-1 rounded-full border border-white/[0.10] bg-[#0A0B0D]/90 text-[11px] text-[#A1A1AA] hover:border-white/[0.22] hover:text-[#F4F4F5] transition-colors"
                >
                  {chip}
                </motion.button>
              ))}
            </div>

            <AnimatePresence>
              {lastWebhookReply && (
                <motion.div
                  key={lastWebhookReply.bot_reply}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="p-3.5 rounded-xl bg-[#0A0B0D]/90 border border-emerald-500/25 text-[13px] text-[#F4F4F5] flex flex-wrap items-center justify-between gap-2"
                >
                  <span>
                    <strong className="font-medium text-emerald-300 mr-1.5">Bot:</strong>
                    {lastWebhookReply.bot_reply}
                  </span>
                  {lastWebhookReply.parsed_status && (
                    <StockIndicator status={lastWebhookReply.parsed_status} compact />
                  )}
                </motion.div>
              )}
            </AnimatePresence>

            {/* Compact Live Feed of whatsapp_update_logs */}
            <div className="pt-3 border-t border-white/[0.08]">
              <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA] mb-2">
                Recent WhatsApp Webhook Logs
              </p>
              {logsLoading ? (
                <p className="text-[12px] text-[#71717A]">Loading logs...</p>
              ) : waLogs.length === 0 ? (
                <p className="text-[12px] text-[#71717A]">
                  No WhatsApp stock updates recorded for this shop yet.
                </p>
              ) : (
                <div className="divide-y divide-white/[0.06] rounded-xl border border-white/[0.08] bg-[#0A0B0D]/70 overflow-hidden">
                  {waLogs.map((log) => (
                    <div
                      key={log.id}
                      className="px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
                    >
                      <div className="min-w-0">
                        <span className="font-medium text-[#F4F4F5]">
                          &ldquo;{log.raw_message}&rdquo;
                        </span>
                        <span className="text-[#A1A1AA] ml-2">
                          &rarr; {log.bot_reply}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 tabular-nums">
                        {log.parsed_status && (
                          <StockIndicator status={log.parsed_status} compact />
                        )}
                        <span className="text-[11px] text-[#71717A]">
                          {new Date(log.created_at).toLocaleTimeString([], {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Product Rows */}
        <div className="mt-6 rounded-2xl border border-white/[0.08] bg-[#111216]/80 backdrop-blur-xl divide-y divide-white/[0.08] overflow-hidden">
          {detailLoading ? (
            <div className="p-8 text-[13px] text-[#A1A1AA]">
              Loading live inventory from Supabase...
            </div>
          ) : products.length === 0 ? (
            <div className="p-8 text-[13px] text-[#A1A1AA]">
              No products in this shop yet. Add your first item above.
            </div>
          ) : (
            products.map((prod) => (
              <VendorProductRow
                key={prod.id}
                product={prod}
                onToggleStatus={(productId, status) =>
                  toggleMutation.mutate({ productId, status })
                }
              />
            ))
          )}
        </div>
      </div>

      {/* Toast Notification */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: 10, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.96 }}
            className="fixed bottom-6 right-6 z-50 bg-[#F4F4F5] text-[#050507] px-5 py-3 rounded-full text-[13px] font-semibold shadow-xl tabular-nums"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Product / Festival Offer Modal */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-2xl bg-[#111216] border border-white/[0.14] w-full max-w-md p-6 sm:p-8 shadow-2xl"
            >
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-emerald-300">
                    Catalog Addition
                  </p>
                  <h2 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
                    Add Product or Offer
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1 text-[#A1A1AA] hover:text-[#F4F4F5]"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" strokeWidth={1.6} />
                </button>
              </div>

              <form onSubmit={handleCreateProduct} className="mt-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                    Product Name
                  </label>
                  <input
                    type="text"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    placeholder="e.g. Brown Bread 400g"
                    className="mt-1.5 w-full h-11 px-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
                    required
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                      Category
                    </label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="mt-1.5 w-full h-11 px-3 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] focus:border-white/30 focus:outline-none"
                    >
                      <option value="Dairy">Dairy</option>
                      <option value="Bakery">Bakery</option>
                      <option value="Kirana">Kirana</option>
                      <option value="Vegetables">Vegetables</option>
                      <option value="Sweets">Sweets</option>
                      <option value="Chats & Snacks">Chats &amp; Snacks</option>
                      <option value="Fancy & General">Fancy &amp; General</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                      TTL Window (Hours)
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={168}
                      value={newTtl}
                      onChange={(e) => setNewTtl(Number(e.target.value) || 24)}
                      className="mt-1.5 w-full h-11 px-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] tabular-nums focus:border-white/30 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                      MRP (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={1}
                      value={newMrp}
                      onChange={(e) => setNewMrp(e.target.value)}
                      placeholder="50"
                      className="mt-1.5 w-full h-11 px-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] tabular-nums focus:border-white/30 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                      Offer Price (Optional)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={1}
                      value={newOfferPrice}
                      onChange={(e) => setNewOfferPrice(e.target.value)}
                      placeholder="45"
                      className="mt-1.5 w-full h-11 px-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] tabular-nums focus:border-white/30 focus:outline-none"
                    />
                  </div>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={newIsFestival}
                    onChange={(e) => setNewIsFestival(e.target.checked)}
                    className="accent-amber-400"
                  />
                  <span className="text-[13px] text-[#F4F4F5]">
                    Mark as Festival Special Offer
                  </span>
                </label>

                {createProductMutation.isError && (
                  <p className="text-[12px] text-rose-300">
                    {(createProductMutation.error as Error).message}
                  </p>
                )}

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.96 }}
                  disabled={createProductMutation.isPending}
                  className="w-full py-3 rounded-full bg-[#F4F4F5] text-[#050507] text-[13px] font-semibold hover:bg-white transition-colors disabled:opacity-50"
                >
                  {createProductMutation.isPending ? "Saving..." : "Add to Live Catalog"}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export default function VendorConsolePage() {
  return (
    <ProtectedRoute allowedRoles={["vendor"]}>
      <VendorConsoleContent />
    </ProtectedRoute>
  );
}
