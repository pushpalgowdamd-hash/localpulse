"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, CheckCircle2, Clock, ExternalLink, MapPin, MessageCircle, User, X } from "lucide-react";
import { useState } from "react";
import { StockIndicator } from "@/components/StockIndicator";
import { api, formatINR, formatMinutesAgo } from "@/lib/api";
import type { Product, ReservationResponse, StockStatus } from "@/lib/types";

export default function ShopDetailPage() {
  const params = useParams<{ id: string }>();
  const shopId = params.id;
  const queryClient = useQueryClient();

  const [reserveProduct, setReserveProduct] = useState<Product | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [reservationResult, setReservationResult] = useState<ReservationResponse | null>(null);

  const [reportProduct, setReportProduct] = useState<Product | null>(null);
  const [reportedStatus, setReportedStatus] = useState<StockStatus>("OUT_OF_STOCK");
  const [bypassGps, setBypassGps] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const { data: shop, isLoading, error } = useQuery({
    queryKey: ["shop-detail", shopId],
    queryFn: () => api.getShopDetail(shopId),
    enabled: Boolean(shopId),
  });

  const reserveMutation = useMutation({
    mutationFn: api.createWhatsappReservation,
    onSuccess: (res) => {
      setReservationResult(res);
    },
  });

  const reportMutation = useMutation({
    mutationFn: api.submitStockReport,
    onSuccess: (res) => {
      setReportFeedback(
        `Report submitted (${res.distance_meters.toFixed(0)}m from shop). Product marked Unconfirmed; reliability updated to ${res.new_reliability_score?.toFixed(1) ?? "—"}.`
      );
      queryClient.invalidateQueries({ queryKey: ["shop-detail", shopId] });
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
    },
  });

  const handleReserveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reserveProduct || !shop) return;
    reserveMutation.mutate({
      product_id: reserveProduct.id,
      shop_id: shop.id,
      customer_name: customerName.trim() || "Customer",
      quantity,
    });
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportProduct || !shop) return;
    setReportFeedback(null);

    let lat = shop.latitude;
    let lng = shop.longitude;

    if (!bypassGps && typeof navigator !== "undefined" && navigator.geolocation) {
      try {
        const pos = await new Promise<GeolocationPosition>((resolve, reject) =>
          navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 4000 })
        );
        lat = pos.coords.latitude;
        lng = pos.coords.longitude;
      } catch {
        lat = shop.latitude + 0.005;
        lng = shop.longitude + 0.005;
      }
    } else if (!bypassGps) {
      lat = shop.latitude + 0.005;
      lng = shop.longitude + 0.005;
    }

    reportMutation.mutate({
      product_id: reportProduct.id,
      reported_status: reportedStatus,
      reporter_lat: lat,
      reporter_lng: lng,
      bypass_gps: bypassGps,
    });
  };

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-12 animate-pulse">
        <div className="h-4 w-32 bg-white/[0.06] rounded" />
        <div className="h-9 w-80 bg-white/[0.06] rounded mt-6" />
        <div className="h-4 w-96 bg-white/[0.06] rounded mt-3" />
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-16">
        <p className="text-[14px] text-rose-300">
          {error ? (error as Error).message : "Shop not found."}
        </p>
        <Link
          href="/"
          className="mt-4 inline-flex items-center gap-2 text-[13px] font-medium text-[#F4F4F5]"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
          Back to Discovery
        </Link>
      </div>
    );
  }

  return (
    <div className="min-h-[calc(100vh-62px)]">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-[13px] text-[#A1A1AA] hover:text-[#F4F4F5] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={1.6} />
          Back to Discovery
        </Link>

        {/* Sleek Obsidian Header */}
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="mt-6 rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] p-6 sm:p-8"
        >
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              {shop.category}
            </span>
            {shop.is_verified && (
              <span className="inline-flex items-center gap-1 text-[11px] font-medium uppercase tracking-[0.08em] text-emerald-300">
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                Verified Merchant
              </span>
            )}
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#A1A1AA]">
              <User className="w-3.5 h-3.5" strokeWidth={1.6} />
              Owner: {shop.owner_name}
            </span>
            <span className="ml-auto px-3 py-1 rounded-full bg-[#0A0B0D]/90 border border-white/[0.10] text-[12px] font-medium text-[#F4F4F5] tabular-nums">
              Reliability {shop.reliability_score.toFixed(1)} / 100
            </span>
          </div>

          <h1 className="text-[32px] sm:text-[38px] font-semibold tracking-[-0.03em] text-[#F4F4F5] mt-3 leading-tight">
            {shop.name}
          </h1>

          <div className="mt-5 flex flex-wrap items-center gap-3 text-[13px]">
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[#F4F4F5]">
              <MapPin className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" strokeWidth={1.6} />
              <span>{shop.address}</span>
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[#F4F4F5] tabular-nums">
              <Clock className="w-3.5 h-3.5 text-[#A1A1AA] shrink-0" strokeWidth={1.6} />
              <span>{shop.open_hours}</span>
            </span>
            <span className="inline-flex items-center px-3.5 py-2 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[#A1A1AA] tabular-nums">
              {shop.profile_views} views
            </span>
          </div>
        </motion.header>

        {/* Dark Inventory Rows */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 rounded-2xl bg-[#111216]/80 backdrop-blur-xl border border-white/[0.08] overflow-hidden"
        >
          <div className="px-6 py-4 border-b border-white/[0.08] flex items-center justify-between">
            <h2 className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
              Live Inventory ({shop.products.length} Items)
            </h2>
            <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#71717A]">
              15-Min Pickup Hold · Pay In Store
            </span>
          </div>

          <div className="divide-y divide-white/[0.08]">
            {shop.products.map((prod) => {
              const isOut = prod.effective_status === "OUT_OF_STOCK";
              return (
                <div
                  key={prod.id}
                  className="px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-white/[0.025] transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                        {prod.category}
                      </span>
                      {prod.is_festival_special && (
                        <span className="text-[10px] font-medium uppercase tracking-[0.08em] px-2 py-0.5 rounded-full bg-amber-500/10 border border-amber-500/25 text-amber-300">
                          Festival Special
                        </span>
                      )}
                    </div>
                    <p className="text-[16px] font-medium text-[#F4F4F5] mt-1">
                      {prod.name}
                    </p>
                    <p className="text-[12px] text-[#71717A] tabular-nums mt-1">
                      Updated {formatMinutesAgo(prod.minutes_since_update)} · TTL {prod.ttl_hours}h
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 md:gap-6">
                    {/* Price */}
                    <div className="text-left md:text-right tabular-nums min-w-[90px]">
                      {prod.offer_price !== null ? (
                        <div>
                          <span className="text-[16px] font-semibold text-emerald-300">
                            {formatINR(prod.offer_price)}
                          </span>
                          <span className="ml-1.5 text-[13px] line-through text-[#71717A]">
                            {formatINR(prod.mrp)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[16px] font-semibold text-[#F4F4F5]">
                          {formatINR(prod.mrp)}
                        </span>
                      )}
                    </div>

                    {/* Status Pill */}
                    <StockIndicator status={prod.effective_status} />

                    {/* Actions */}
                    <div className="flex items-center gap-4">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        disabled={isOut}
                        onClick={() => {
                          setReserveProduct(prod);
                          setQuantity(1);
                          setReservationResult(null);
                          reserveMutation.reset();
                        }}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-semibold transition-colors duration-150 ${
                          isOut
                            ? "bg-[#0A0B0D]/90 text-[#71717A] border border-white/[0.08] cursor-not-allowed"
                            : "bg-emerald-500 text-[#050507] hover:bg-emerald-400"
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" strokeWidth={1.8} />
                        Reserve on WhatsApp
                      </motion.button>

                      <button
                        type="button"
                        onClick={() => {
                          setReportProduct(prod);
                          setReportedStatus("OUT_OF_STOCK");
                          setReportFeedback(null);
                          reportMutation.reset();
                        }}
                        className="text-[12px] text-[#A1A1AA] hover:text-rose-300 underline underline-offset-4 decoration-white/15 hover:decoration-rose-400/60 transition-colors whitespace-nowrap"
                      >
                        Report mismatch
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.section>
      </div>

      {/* Animated WhatsApp Pickup Reservation Modal */}
      <AnimatePresence>
        {reserveProduct && (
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
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-emerald-300">
                    15-Minute Pickup Hold
                  </p>
                  <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
                    {reserveProduct.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReserveProduct(null)}
                  className="p-1 text-[#A1A1AA] hover:text-[#F4F4F5]"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" strokeWidth={1.6} />
                </button>
              </div>

              {!reservationResult ? (
                <form onSubmit={handleReserveSubmit} className="mt-6 space-y-4">
                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter your name"
                      className="mt-1.5 w-full h-11 px-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] placeholder:text-[#71717A] focus:border-white/30 focus:outline-none"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                      className="mt-1.5 w-full h-11 px-3.5 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] text-[14px] text-[#F4F4F5] tabular-nums focus:border-white/30 focus:outline-none"
                    />
                  </div>

                  <p className="text-[12px] text-[#A1A1AA]">
                    Creates a 15-minute reservation code in Supabase and opens a pre-filled WhatsApp message to {shop.name}.
                  </p>

                  {reserveMutation.isError && (
                    <p className="text-[12px] text-rose-300">
                      {(reserveMutation.error as Error).message}
                    </p>
                  )}

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={reserveMutation.isPending}
                    className="w-full py-3 rounded-full bg-emerald-500 text-[#050507] text-[13px] font-semibold hover:bg-emerald-400 transition-colors disabled:opacity-50"
                  >
                    {reserveMutation.isPending ? "Generating code..." : "Confirm Pickup Hold"}
                  </motion.button>
                </form>
              ) : (
                <div className="mt-6 space-y-5">
                  <div className="p-5 rounded-xl bg-[#0A0B0D]/90 border border-emerald-500/25">
                    <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-emerald-300">
                      Reservation Reference Code
                    </p>
                    <p className="text-[32px] font-semibold tracking-[-0.03em] text-[#F4F4F5] tabular-nums mt-1">
                      {reservationResult.reference_code}
                    </p>
                    <p className="text-[12px] text-[#A1A1AA] tabular-nums mt-1">
                      Valid for {reservationResult.expires_in_minutes} minutes at counter
                    </p>
                  </div>

                  <a
                    href={reservationResult.whatsapp_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-3 rounded-full bg-emerald-500 text-[#050507] text-[13px] font-semibold hover:bg-emerald-400 transition-colors inline-flex items-center justify-center gap-2"
                  >
                    <span>Send on WhatsApp</span>
                    <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.6} />
                  </a>
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* GPS-Verified Stock Mismatch Report Modal */}
      <AnimatePresence>
        {reportProduct && (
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
              <div className="flex items-start justify-between gap-4">
                <div>
                  <p className="text-[11px] font-medium uppercase tracking-[0.1em] text-rose-300">
                    GPS-Verified Stock Report
                  </p>
                  <h3 className="text-[20px] font-semibold tracking-[-0.02em] text-[#F4F4F5] mt-1">
                    {reportProduct.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReportProduct(null)}
                  className="p-1 text-[#A1A1AA] hover:text-[#F4F4F5]"
                  aria-label="Close modal"
                >
                  <X className="w-5 h-5" strokeWidth={1.6} />
                </button>
              </div>

              <form onSubmit={handleReportSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-medium uppercase tracking-[0.1em] text-[#A1A1AA]">
                    Observed Shelf Status
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(["OUT_OF_STOCK", "LOW_STOCK", "IN_STOCK"] as const).map((st) => (
                      <motion.button
                        key={st}
                        type="button"
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setReportedStatus(st)}
                        className={`py-2 px-2 rounded-xl text-[12px] font-medium border transition-colors ${
                          reportedStatus === st
                            ? "bg-[#F4F4F5] text-[#050507] border-[#F4F4F5]"
                            : "bg-[#0A0B0D]/90 text-[#A1A1AA] border-white/[0.10] hover:border-white/[0.22]"
                        }`}
                      >
                        {st === "OUT_OF_STOCK"
                          ? "Out of Stock"
                          : st === "LOW_STOCK"
                          ? "Low Stock"
                          : "In Stock"}
                      </motion.button>
                    ))}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-[#0A0B0D]/90 border border-white/[0.10] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bypassGps}
                    onChange={(e) => setBypassGps(e.target.checked)}
                    className="mt-0.5 accent-emerald-400"
                  />
                  <span className="text-[12px] text-[#A1A1AA]">
                    <strong className="font-medium text-[#F4F4F5]">
                      Bypass GPS 150m check (Dev mode)
                    </strong>
                    <br />
                    Enable when testing outside Chapparakallu.
                  </span>
                </label>

                {reportMutation.isError && (
                  <p className="text-[12px] text-rose-300 rounded-xl border border-rose-500/25 bg-rose-500/10 p-3">
                    {(reportMutation.error as Error).message}
                  </p>
                )}

                {reportFeedback && (
                  <p className="text-[12px] text-emerald-300 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3 tabular-nums">
                    {reportFeedback}
                  </p>
                )}

                <motion.button
                  type="submit"
                  whileTap={{ scale: 0.96 }}
                  disabled={reportMutation.isPending}
                  className="w-full py-3 rounded-full bg-[#F4F4F5] text-[#050507] text-[13px] font-semibold hover:bg-white transition-colors disabled:opacity-50"
                >
                  {reportMutation.isPending ? "Verifying GPS & submitting..." : "Submit Report"}
                </motion.button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
