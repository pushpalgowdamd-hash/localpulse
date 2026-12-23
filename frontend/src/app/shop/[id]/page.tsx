"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  MessageCircle,
  Store,
  User,
  X,
} from "lucide-react";
import { useState } from "react";
import { StockIndicator } from "@/components/StockIndicator";
import { api, formatINR, formatMinutesAgo, isValidIndianPhone } from "@/lib/api";
import { getCategoryTint, resolveProductImage } from "@/lib/productPhotos";
import type { Product, ReservationResponse, StockStatus } from "@/lib/types";

export default function ShopDetailPage() {
  const params = useParams<{ id: string }>();
  const shopId = params.id;
  const queryClient = useQueryClient();

  const [reserveProduct, setReserveProduct] = useState<Product | null>(null);
  const [customerName, setCustomerName] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [reservationResult, setReservationResult] =
    useState<ReservationResponse | null>(null);

  const [reportProduct, setReportProduct] = useState<Product | null>(null);
  const [reportedStatus, setReportedStatus] =
    useState<StockStatus>("OUT_OF_STOCK");
  const [bypassGps, setBypassGps] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const { data: shop, isLoading, error } = useQuery({
    queryKey: ["shop-detail", shopId],
    queryFn: () => api.getShopDetail(shopId),
    enabled: Boolean(shopId),
    retry: 1,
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
          navigator.geolocation.getCurrentPosition(resolve, reject, {
            timeout: 4000,
          })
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
      <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB]">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-12 animate-pulse space-y-5">
          <div className="h-5 w-36 bg-[#18132B]/10 rounded-full" />
          <div className="nb-card rounded-3xl h-44 bg-white/80" />
          <div className="nb-card rounded-3xl h-64 bg-white/80" />
        </div>
      </div>
    );
  }

  if (error || !shop) {
    return (
      <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB]">
        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-16">
          <div className="nb-card rounded-2xl p-6 bg-white">
            <p className="text-[14px] font-bold text-[#FF5A36]">
              {error ? (error as Error).message : "Shop not found."}
            </p>
            <Link
              href="/"
              className="nb-btn mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#FFCC29] text-[13px] font-extrabold text-[#18132B]"
            >
              <ArrowLeft className="w-4 h-4" strokeWidth={2.4} />
              Back to Discover
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const catTint = getCategoryTint(shop.category);

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] text-[#18132B]">
      <div className="max-w-5xl mx-auto px-4 sm:px-8 py-8 sm:py-12">
        <Link
          href="/"
          className="nb-btn inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white text-[13px] font-extrabold text-[#18132B] hover:bg-[#FFCC29]"
        >
          <ArrowLeft className="w-4 h-4" strokeWidth={2.4} />
          Back to Discover
        </Link>

        {/* Neo-Brutalist Shop Header */}
        <motion.header
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="mt-6 nb-card rounded-3xl p-6 sm:p-8 bg-white"
        >
          <div className="flex items-center gap-2.5 flex-wrap">
            <span
              className={`px-3 py-1 rounded-full border-[2px] border-[#18132B] shadow-[2px_2px_0px_#18132B] text-[11px] font-extrabold uppercase tracking-[0.06em] ${catTint.bg} ${catTint.text}`}
            >
              {shop.category}
            </span>

            {shop.is_verified && (
              <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[#10B981]/20 border-[2px] border-[#18132B] text-[11px] font-extrabold uppercase tracking-[0.06em] text-[#18132B]">
                <CheckCircle2
                  className="w-3.5 h-3.5 text-[#047857]"
                  strokeWidth={2.5}
                />
                Verified
              </span>
            )}

            <span className="inline-flex items-center gap-1 text-[12px] font-bold text-[#18132B]/70">
              <User className="w-3.5 h-3.5" strokeWidth={2.4} />
              Owner: {shop.owner_name}
            </span>

            <span className="ml-auto px-3 py-1 rounded-full bg-[#FFCC29] border-[2px] border-[#18132B] shadow-[2px_2px_0px_#18132B] text-[12px] font-extrabold text-[#18132B] tabular-nums">
              Reliability {shop.reliability_score.toFixed(1)} / 100
            </span>
          </div>

          <h1 className="font-display text-[32px] sm:text-[42px] font-extrabold tracking-[-0.03em] text-[#18132B] mt-4 leading-tight">
            {shop.name}
          </h1>

          <div className="mt-5 flex flex-wrap items-center gap-3 text-[13px] font-bold">
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#FFF8EB] border-[2px] border-[#18132B] text-[#18132B]">
              <MapPin
                className="w-3.5 h-3.5 text-[#FF5A36] shrink-0"
                strokeWidth={2.5}
              />
              <span>{shop.address}</span>
            </span>
            <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-[#FFF8EB] border-[2px] border-[#18132B] text-[#18132B] tabular-nums">
              <Clock className="w-3.5 h-3.5 shrink-0" strokeWidth={2.4} />
              <span>{shop.open_hours}</span>
            </span>
            <span className="inline-flex items-center px-3.5 py-2 rounded-full bg-[#FFF8EB] border-[2px] border-[#18132B] text-[#18132B]/75 tabular-nums">
              {shop.profile_views} views
            </span>
          </div>
        </motion.header>

        {/* Live Inventory List */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, delay: 0.06, ease: [0.22, 1, 0.36, 1] }}
          className="mt-8 nb-card rounded-3xl overflow-hidden bg-white"
        >
          <div className="px-6 py-4 bg-[#FFCC29] border-b-[2px] border-[#18132B] flex items-center justify-between flex-wrap gap-2">
            <h2 className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-[#18132B]">
              Live Inventory ({shop.products.length} Items)
            </h2>
            <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/80">
              15-Min Pickup Hold · Pay In Store
            </span>
          </div>

          <div className="divide-y-[2px] divide-[#18132B]/15">
            {shop.products.map((prod) => {
              const isOut = prod.effective_status === "OUT_OF_STOCK";
              const photo = resolveProductImage(prod);
              const tint = getCategoryTint(prod.category);

              return (
                <div
                  key={prod.id}
                  className="px-5 sm:px-6 py-5 flex flex-col md:flex-row md:items-center justify-between gap-4 hover:bg-[#FFF8EB]/60 transition-colors"
                >
                  <div className="flex items-center gap-4 min-w-0 flex-1">
                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl border-[2px] border-[#18132B] shadow-[2px_2px_0px_#18132B] overflow-hidden shrink-0 bg-[#FFF8EB]">
                      {photo ? (
                        <img
                          src={photo}
                          alt={prod.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div
                          className={`w-full h-full flex items-center justify-center ${tint.gradient} text-[#18132B]`}
                        >
                          <Store className="w-6 h-6" strokeWidth={2.2} />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#18132B]/60">
                          {prod.category}
                        </span>
                        {prod.is_festival_special && (
                          <span className="text-[10px] font-extrabold uppercase tracking-[0.06em] px-2 py-0.5 rounded-full bg-[#EC4899] border-[1.5px] border-[#18132B] text-white">
                            Promo
                          </span>
                        )}
                      </div>
                      <p className="font-display text-[17px] font-extrabold text-[#18132B] mt-0.5">
                        {prod.name}
                      </p>
                      <p className="text-[12px] font-semibold text-[#18132B]/60 tabular-nums mt-0.5">
                        Updated {formatMinutesAgo(prod.minutes_since_update)} ·
                        TTL {prod.ttl_hours}h
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-4 md:gap-5">
                    <div className="text-left md:text-right tabular-nums min-w-[88px]">
                      {prod.offer_price !== null ? (
                        <div>
                          <span className="text-[18px] font-extrabold text-[#047857]">
                            {formatINR(prod.offer_price)}
                          </span>
                          <span className="ml-1.5 text-[12px] line-through text-[#18132B]/45 font-semibold">
                            {formatINR(prod.mrp)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[18px] font-extrabold text-[#18132B]">
                          {formatINR(prod.mrp)}
                        </span>
                      )}
                    </div>

                    <StockIndicator status={prod.effective_status} />

                    <div className="flex items-center gap-3">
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
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-[12px] font-extrabold transition-colors ${
                          isOut
                            ? "bg-[#E5E7EB] text-[#18132B]/45 border-[2px] border-[#18132B]/30 cursor-not-allowed"
                            : "nb-btn bg-[#10B981] text-[#18132B] hover:bg-[#18132B] hover:text-white"
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" strokeWidth={2.4} />
                        Reserve
                      </motion.button>

                      <button
                        type="button"
                        onClick={() => {
                          setReportProduct(prod);
                          setReportedStatus("OUT_OF_STOCK");
                          setReportFeedback(null);
                          reportMutation.reset();
                        }}
                        className="text-[12px] font-bold text-[#18132B]/65 hover:text-[#FF5A36] underline underline-offset-4 whitespace-nowrap"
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

      {/* WhatsApp Pickup Reservation Modal */}
      <AnimatePresence>
        {reserveProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-[#18132B]/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="nb-card rounded-3xl bg-[#FFF8EB] w-full max-w-md p-6 sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#10B981] border-[1.5px] border-[#18132B] text-[10px] font-extrabold uppercase tracking-[0.06em] text-[#18132B]">
                    15-Minute Pickup Hold
                  </span>
                  <h3 className="font-display text-[22px] font-extrabold text-[#18132B] mt-2">
                    {reserveProduct.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReserveProduct(null)}
                  className="p-1.5 rounded-full border-[2px] border-[#18132B] bg-white hover:bg-[#FFCC29]"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" strokeWidth={2.5} />
                </button>
              </div>

              {!reservationResult ? (
                <form onSubmit={handleReserveSubmit} className="mt-6 space-y-4">
                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#18132B]/70">
                      Your Name
                    </label>
                    <input
                      type="text"
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="Enter your name"
                      className="nb-input mt-1.5 w-full h-11 px-4 rounded-xl bg-white text-[14px] font-semibold text-[#18132B]"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#18132B]/70">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={quantity}
                      onChange={(e) =>
                        setQuantity(Math.max(1, Number(e.target.value)))
                      }
                      className="nb-input mt-1.5 w-full h-11 px-4 rounded-xl bg-white text-[14px] font-bold text-[#18132B] tabular-nums"
                    />
                  </div>

                  <p className="text-[12px] font-medium text-[#18132B]/70">
                    Creates a 15-minute reservation code and opens a pre-filled
                    WhatsApp message to {shop.name}.
                  </p>

                  {reserveMutation.isError && (
                    <p className="text-[12px] font-bold text-[#BE123C]">
                      {(reserveMutation.error as Error).message}
                    </p>
                  )}

                  <motion.button
                    type="submit"
                    whileTap={{ scale: 0.96 }}
                    disabled={reserveMutation.isPending}
                    className="nb-btn w-full py-3 rounded-full bg-[#10B981] text-[#18132B] text-[14px] font-extrabold hover:bg-[#18132B] hover:text-white disabled:opacity-50"
                  >
                    {reserveMutation.isPending
                      ? "Generating code..."
                      : "Confirm Pickup Hold"}
                  </motion.button>
                </form>
              ) : (
                <div className="mt-6 space-y-5">
                  <div className="nb-card-sm p-5 rounded-2xl bg-white">
                    <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#047857]">
                      Reservation Reference Code
                    </p>
                    <p className="font-display text-[36px] font-extrabold text-[#18132B] tabular-nums mt-1">
                      {reservationResult.reference_code}
                    </p>
                    <p className="text-[12px] font-semibold text-[#18132B]/65 tabular-nums mt-1">
                      Valid for {reservationResult.expires_in_minutes} minutes at
                      counter
                    </p>
                  </div>

                  {reservationResult.whatsapp_url && isValidIndianPhone(shop.whatsapp_number) ? (
                    <a
                      href={reservationResult.whatsapp_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="nb-btn w-full py-3 rounded-full bg-[#10B981] text-[#18132B] text-[14px] font-extrabold hover:bg-[#18132B] hover:text-white inline-flex items-center justify-center gap-2"
                    >
                      <span>Send on WhatsApp</span>
                      <ExternalLink className="w-4 h-4" strokeWidth={2.4} />
                    </a>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        disabled
                        className="w-full py-3 rounded-full bg-[#E5E7EB] text-[#18132B]/45 border-[2px] border-[#18132B]/30 text-[14px] font-extrabold inline-flex items-center justify-center gap-2 cursor-not-allowed"
                      >
                        <span>WhatsApp Unavailable</span>
                      </button>
                      <p className="text-[12px] font-semibold text-[#92400E] text-center">
                        This shop hasn&apos;t added a valid WhatsApp number yet. Show your code at the counter.
                      </p>
                    </div>
                  )}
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
            className="fixed inset-0 z-50 bg-[#18132B]/60 backdrop-blur-sm flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              className="nb-card rounded-3xl bg-[#FFF8EB] w-full max-w-md p-6 sm:p-8"
            >
              <div className="flex items-start justify-between gap-4">
                <div>
                  <span className="inline-block px-2.5 py-0.5 rounded-full bg-[#FF5A36] border-[1.5px] border-[#18132B] text-[10px] font-extrabold uppercase tracking-[0.06em] text-white">
                    GPS-Verified Report
                  </span>
                  <h3 className="font-display text-[22px] font-extrabold text-[#18132B] mt-2">
                    {reportProduct.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setReportProduct(null)}
                  className="p-1.5 rounded-full border-[2px] border-[#18132B] bg-white hover:bg-[#FFCC29]"
                  aria-label="Close modal"
                >
                  <X className="w-4 h-4" strokeWidth={2.5} />
                </button>
              </div>

              <form onSubmit={handleReportSubmit} className="mt-6 space-y-4">
                <div>
                  <label className="block text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#18132B]/70">
                    Observed Shelf Status
                  </label>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(["OUT_OF_STOCK", "LOW_STOCK", "IN_STOCK"] as const).map(
                      (st) => (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setReportedStatus(st)}
                          className={`py-2 px-2 rounded-xl text-[12px] font-extrabold border-[2px] border-[#18132B] transition-colors ${
                            reportedStatus === st
                              ? "bg-[#18132B] text-white shadow-[2px_2px_0px_#FFCC29]"
                              : "bg-white text-[#18132B] hover:bg-[#FFCC29]"
                          }`}
                        >
                          {st === "OUT_OF_STOCK"
                            ? "Out"
                            : st === "LOW_STOCK"
                            ? "Low"
                            : "In Stock"}
                        </button>
                      )
                    )}
                  </div>
                </div>

                <label className="flex items-start gap-2.5 p-3 rounded-xl bg-white border-[2px] border-[#18132B] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={bypassGps}
                    onChange={(e) => setBypassGps(e.target.checked)}
                    className="mt-0.5 accent-[#2B50EC]"
                  />
                  <span className="text-[12px] text-[#18132B]/75">
                    <strong className="font-extrabold text-[#18132B]">
                      Bypass 150m GPS check (Demo mode)
                    </strong>
                    <br />
                    Enable when testing away from the shop.
                  </span>
                </label>

                {reportMutation.isError && (
                  <p className="text-[12px] font-bold text-[#BE123C] rounded-xl border-[2px] border-[#18132B] bg-[#FFE4E6] p-3">
                    {(reportMutation.error as Error).message}
                  </p>
                )}

                {reportFeedback && (
                  <p className="text-[12px] font-bold text-[#065F46] rounded-xl border-[2px] border-[#18132B] bg-[#D1FAE5] p-3 tabular-nums">
                    {reportFeedback}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={reportMutation.isPending}
                  className="nb-btn w-full py-3 rounded-full bg-[#18132B] text-white text-[14px] font-extrabold hover:bg-[#FF5A36] disabled:opacity-50"
                >
                  {reportMutation.isPending
                    ? "Verifying GPS..."
                    : "Submit Report"}
                </button>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
