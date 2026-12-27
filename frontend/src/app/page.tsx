"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Carrot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Cookie,
  Crosshair,
  MapPin,
  MessageCircle,
  Mic,
  MicOff,
  Milk,
  Search,
  ShoppingBag,
  Store,
  Utensils,
  Wheat,
  X,
} from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { StockIndicator } from "@/components/StockIndicator";
import { useUserLocation } from "@/hooks/useUserLocation";
import { api, formatDistance, formatINR, formatMinutesAgo } from "@/lib/api";
import {
  getCategoryBackdrop,
  getCategoryTint,
  resolveProductImage,
} from "@/lib/productPhotos";
import type { Product, ShopSummary } from "@/lib/types";

const MapLibreMap3D = dynamic(
  () => import("@/components/MapLibreMap3D").then((mod) => mod.MapLibreMap3D),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-full min-h-[420px] rounded-[24px] border border-[#E2E2DA] bg-[#F5F5F0] shadow-sm flex items-center justify-center text-[12px] font-extrabold uppercase tracking-[0.08em] text-[#111111]">
        Loading 3D map...
      </div>
    ),
  }
);

const CATEGORIES = [
  "All",
  "Kirana",
  "Sweet Shop",
  "Vegetables",
  "Bakery",
  "Chats & Snacks",
  "Fancy & General",
  "Offers",
];

const QUICK_TERMS = ["haalu", "mosaru", "jalebi", "tomato", "samosa"];

// Neutral seed query point used ONLY when browser GPS permission is denied so PostGIS
// can still return the nearest registered shops without faking the user's displayed address.
const FALLBACK_QUERY_LAT = 13.2793;
const FALLBACK_QUERY_LNG = 77.6257;

interface CarouselItem {
  product: Product;
  shop: ShopSummary;
}

export default function DiscoverPage() {
  const location = useUserLocation();
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [detectedVoiceLang, setDetectedVoiceLang] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);

  const toggleVoiceSearch = async () => {
    setVoiceError(null);
    setDetectedVoiceLang(null);

    if (isListening && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsListening(false);
      return;
    }

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError("Audio recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm")
        ? "audio/webm"
        : MediaRecorder.isTypeSupported("audio/mp4")
        ? "audio/mp4"
        : "";
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      audioChunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop());
        const mime = recorder.mimeType || "audio/webm";
        const ext = mime.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(audioChunksRef.current, { type: mime });
        audioChunksRef.current = [];
        if (blob.size < 200) {
          setVoiceError("Recording was too short. Please try again.");
          return;
        }
        setIsTranscribing(true);
        try {
          const result = await api.transcribeVoice(blob, `voice.${ext}`);
          const queryTerm = (result.canonical_query || result.transcript || "").trim();
          if (queryTerm) {
            setSearchInput(queryTerm);
            setDebouncedQuery(queryTerm);
            if (result.detected_language) {
              setDetectedVoiceLang(
                result.transcript && result.transcript.toLowerCase() !== queryTerm.toLowerCase()
                  ? `${result.detected_language} ("${result.transcript}")`
                  : result.detected_language
              );
            }
          }
        } catch (err) {
          setVoiceError(
            (err as Error)?.message || "Could not transcribe audio. Please try again."
          );
        } finally {
          setIsTranscribing(false);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      setVoiceError("Microphone permission denied. Allow mic access to use voice search.");
    }
  };
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const carouselRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(searchInput.trim()), 260);
    return () => clearTimeout(t);
  }, [searchInput]);

  const queryLat = location.lat ?? FALLBACK_QUERY_LAT;
  const queryLng = location.lng ?? FALLBACK_QUERY_LNG;

  const [isSlowLoad, setIsSlowLoad] = useState(false);

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: [
      "nearby-shops",
      queryLat.toFixed(4),
      queryLng.toFixed(4),
      debouncedQuery,
      selectedCategory,
    ],
    queryFn: async () => {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 15_000);
      try {
        return await Promise.race([
          api.getNearbyShopsWithMeta({
            lat: queryLat,
            lng: queryLng,
            radius_km: 1,
            auto_expand: true,
            q: debouncedQuery || undefined,
            category:
              selectedCategory === "Offers" || selectedCategory === "All"
                ? undefined
                : selectedCategory,
            offers_only: selectedCategory === "Offers",
          }),
          new Promise<never>((_, reject) => {
            controller.signal.addEventListener("abort", () => {
              reject(new Error("Live server is still waking up. Tap Retry to try again."));
            });
          }),
        ]);
      } finally {
        clearTimeout(timeoutId);
      }
    },
    staleTime: 2 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  useEffect(() => {
    if (!isLoading && !isFetching) {
      setIsSlowLoad(false);
      return;
    }
    const timer = setTimeout(() => setIsSlowLoad(true), 2500);
    return () => clearTimeout(timer);
  }, [isLoading, isFetching]);

  const shops = useMemo(() => data?.shops ?? [], [data?.shops]);
  const matchedRadiusKm = data?.matchedRadiusKm ?? null;

  useEffect(() => {
    if (shops.length > 0 && !shops.some((s) => s.id === selectedShopId)) {
      setSelectedShopId(shops[0].id);
    }
  }, [shops, selectedShopId]);

  const carouselItems = useMemo<CarouselItem[]>(() => {
    const list: CarouselItem[] = [];
    for (const shop of shops) {
      for (const product of shop.matched_products) {
        list.push({ product, shop });
      }
    }
    return list;
  }, [shops]);

  const scrollCarousel = (dir: -1 | 1) => {
    if (!carouselRef.current) return;
    carouselRef.current.scrollBy({ left: dir * 320, behavior: "smooth" });
  };

  const radiusNotice =
    matchedRadiusKm === "nearest"
      ? "Showing nearest registered shops"
      : matchedRadiusKm && Number(matchedRadiusKm) > 1
      ? `Expanded to ${matchedRadiusKm} km radius`
      : matchedRadiusKm
      ? `Within ${matchedRadiusKm} km`
      : null;

  return (
    <div className="min-h-[calc(100vh-72px)] bg-[#F5F5F0] text-[#111111]">
      {/* HERO SECTION — landonorris.com Dark Gallery & Neon Lime */}
      <section className="relative overflow-hidden bg-[#111112] border-b border-white/[0.08]">
        {/* Blurred, faded monochrome local vendor background */}
        <img
          src="/images/auth-vendor.png"
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[50%_22%] scale-105 blur-[2px] opacity-35 grayscale contrast-110"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#111112]/95 via-[#111112]/75 to-[#111112]/90" />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#111112]/70 via-transparent to-[#111112]" />

        <div className="relative z-10 max-w-[1400px] mx-auto px-4 sm:px-8 py-12 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Hero Left */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              {/* Dynamic Live Locality Pill */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#1A1A1A] border border-white/15 text-[11px] font-bold uppercase tracking-[0.09em] text-[#F5F5F0]">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      location.hasRealLocation
                        ? "bg-[#D2FF00] animate-pulse"
                        : "bg-[#F43F5E]"
                    }`}
                  />
                  <span className="truncate max-w-[240px]">
                    {location.hasRealLocation
                      ? `Near ${location.localityLabel}`
                      : location.localityLabel}
                  </span>
                </div>

                {!location.hasRealLocation && (
                  <button
                    type="button"
                    onClick={location.locateMe}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#D2FF00] text-[#111111] text-[11px] font-extrabold uppercase tracking-[0.08em] hover:bg-[#F5F5F0] transition-colors"
                  >
                    <Crosshair className="w-3.5 h-3.5" strokeWidth={2.3} />
                    <span>Locate me</span>
                  </button>
                )}

                {shops.length > 0 && (
                  <span className="inline-flex items-center px-3 py-1 rounded-full border border-[#D2FF00]/40 bg-[#D2FF00]/10 text-[#D2FF00] text-[11px] font-bold uppercase tracking-[0.08em] tabular-nums">
                    {shops.length} {shops.length === 1 ? "shop" : "shops"} live
                  </span>
                )}
              </div>

              {/* Editorial Serif + Geometric Sans Headline */}
              <h1 className="text-[48px] sm:text-[62px] lg:text-[74px] leading-[0.98] tracking-[-0.04em] text-[#F5F5F0]">
                <span className="font-display font-extrabold block">
                  Your street,
                </span>
                <motion.span
                  initial={{ opacity: 0, x: -12 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ duration: 0.5, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
                  className="font-serif italic font-normal text-[#D2FF00] inline-block pr-2"
                >
                  in stock.
                </motion.span>
              </h1>

              {/* Location-Agnostic Subtitle */}
              <p className="text-[15px] sm:text-[17px] font-normal text-[#F5F5F0]/75 max-w-lg leading-relaxed">
                See what nearby shops have on the shelf right now. Search by
                voice or text in any language and hold items for a 15-minute
                pickup on WhatsApp.
              </p>

              {/* Search Bar */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setDebouncedQuery(searchInput.trim());
                }}
                className="flex flex-col sm:flex-row gap-2.5 max-w-xl"
              >
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-[#F5F5F0]/60 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={2.2}
                  />
                  <input
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={
                      isListening
                        ? "Listening... tap mic again when done"
                        : isTranscribing
                        ? "Detecting language & transcribing..."
                        : "Search haalu, curd, jalebi, tomato..."
                    }
                    aria-label="Search nearby stock"
                    className="w-full h-[52px] py-3 pl-11 pr-20 rounded-full bg-[#1A1A1A] border border-white/15 focus:border-[#D2FF00] focus:outline-none text-[14px] font-medium text-[#F5F5F0] placeholder:text-[#F5F5F0]/40 transition-colors"
                  />
                  <div className="absolute right-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {searchInput && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchInput("");
                          setDebouncedQuery("");
                          setDetectedVoiceLang(null);
                        }}
                        aria-label="Clear search"
                        className="p-1.5 rounded-full hover:bg-white/10 text-[#F5F5F0]/75"
                      >
                        <X className="w-4 h-4" strokeWidth={2.2} />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isTranscribing}
                      onClick={toggleVoiceSearch}
                      aria-label={isListening ? "Stop voice search" : "Start voice search"}
                      title={
                        isTranscribing
                          ? "Transcribing..."
                          : isListening
                          ? "Tap to stop and search"
                          : "Speak in any language (auto-detect)"
                      }
                      className={`p-2 rounded-full border transition-all disabled:opacity-60 ${
                        isListening
                          ? "bg-[#F43F5E] border-[#F43F5E] text-white animate-pulse"
                          : "bg-[#111112] border-white/15 text-[#D2FF00] hover:bg-[#D2FF00] hover:text-[#111111]"
                      }`}
                    >
                      {isListening ? (
                        <MicOff className="w-4 h-4" strokeWidth={2.3} />
                      ) : (
                        <Mic className="w-4 h-4" strokeWidth={2.3} />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  className="h-[52px] px-7 rounded-full bg-[#D2FF00] text-[#111111] text-[12px] font-extrabold uppercase tracking-[0.09em] hover:bg-[#F5F5F0] transition-all duration-200 hover:-translate-y-0.5 active:scale-95 whitespace-nowrap"
                >
                  Check stock
                </button>
              </form>

              {detectedVoiceLang && !voiceError && (
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#D2FF00]/90">
                  Detected language: {detectedVoiceLang}
                </p>
              )}

              {voiceError && (
                <p className="text-[12px] font-semibold text-[#FB7185] bg-[#1A1A1A] border border-[#F43F5E]/40 rounded-xl px-3 py-1.5 max-w-xl">
                  {voiceError}
                </p>
              )}

              {/* Clickable Local Word Chips */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-[0.12em] text-[#F5F5F0]/50 mr-1">
                  Try:
                </span>
                {QUICK_TERMS.map((term) => {
                  const isSelected = debouncedQuery.toLowerCase() === term;
                  return (
                    <button
                      key={term}
                      type="button"
                      onClick={() => {
                        setSearchInput(term);
                        setDebouncedQuery(term);
                      }}
                      className={`px-3 py-1 rounded-full border text-[11px] font-bold uppercase tracking-[0.06em] transition-all ${
                        isSelected
                          ? "bg-[#D2FF00] border-[#D2FF00] text-[#111111]"
                          : "bg-white/[0.04] border-white/15 text-[#F5F5F0]/80 hover:border-[#D2FF00] hover:text-[#D2FF00]"
                      }`}
                    >
                      {term}
                    </button>
                  );
                })}
                {radiusNotice && (
                  <span className="ml-auto text-[11px] font-semibold uppercase tracking-[0.06em] text-[#D2FF00]/80 tabular-nums">
                    {radiusNotice}
                  </span>
                )}
              </div>
            </motion.div>

            {/* Hero Right — Real 3D MapLibre Geo-Map */}
            <motion.div
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.14, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 h-[420px] sm:h-[480px] lg:h-[510px] rounded-2xl overflow-hidden border border-white/10"
            >
              <MapLibreMap3D
                shops={shops}
                userLat={location.lat}
                userLng={location.lng}
                hasRealUserLocation={location.hasRealLocation}
                selectedShopId={selectedShopId}
                onSelectShop={setSelectedShopId}
                onLocateMe={location.locateMe}
                isLocating={location.status === "locating"}
              />
            </motion.div>
          </div>
        </div>
      </section>

      {/* KINETIC MARQUEE TICKER — landonorris.com Speed Strip */}
      <div className="bg-[#111112] border-b border-white/[0.08] overflow-hidden py-3 select-none">
        <div className="flex whitespace-nowrap animate-marquee">
          {[0, 1].map((idx) => (
            <div key={idx} className="flex items-center gap-8 px-4 shrink-0">
              {[
                "LIVE SHELF STOCK",
                "ALL-LANGUAGE SEARCH",
                "VOICE ASSISTED",
                "15-MIN WHATSAPP HOLD",
                "REAL GPS DISTANCE",
                "ZERO MIDDLEMEN",
              ].map((item) => (
                <span
                  key={`${idx}-${item}`}
                  className="inline-flex items-center gap-3 text-[11px] font-bold uppercase tracking-[0.14em] text-[#F5F5F0]/80"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-[#D2FF00]" />
                  {item}
                </span>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* DISCOVER CAROUSEL — Warm Cream */}
      <section
        id="discover"
        className="max-w-[1360px] mx-auto px-4 sm:px-8 py-12 sm:py-16"
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#5C5C57]">
              <span className="w-2 h-2 rounded-full bg-[#D2FF00] border border-[#111111]" />
              <span>
                {location.hasRealLocation
                  ? `Live shelves near ${location.localityLabel}`
                  : "Live shelves sorted by distance"}
              </span>
            </p>
            <h2 className="text-[32px] sm:text-[42px] leading-[1.05] tracking-[-0.03em] text-[#111111] mt-1.5">
              <span className="font-display font-extrabold">What&apos;s good </span>
              <span className="font-serif italic font-normal">near you right now.</span>
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollCarousel(-1)}
              aria-label="Scroll left"
              className="nb-btn w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#111111] hover:bg-[#D2FF00]"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel(1)}
              aria-label="Scroll right"
              className="nb-btn w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#111111] hover:bg-[#D2FF00]"
            >
              <ChevronRight className="w-5 h-5" strokeWidth={2.5} />
            </button>
          </div>
        </div>

        {error && (
          <div className="nb-card rounded-2xl p-6 bg-[#FFF1F2] border-[#0F172A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-[12px] font-extrabold uppercase tracking-[0.08em] text-[#BE123C]">
                Could not reach live inventory
              </p>
              <p className="text-[14px] font-medium text-[#111111] mt-1">
                {(error as Error).message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="nb-btn px-4 py-2 rounded-full bg-[#D2FF00] text-[#111111] text-[13px] font-extrabold shrink-0"
            >
              Retry now
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-4">
            {isSlowLoad && (
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#D2FF00] border border-[#E2E2DA] shadow-sm text-[12px] font-extrabold text-[#111111]">
                <span className="w-2.5 h-2.5 rounded-full bg-[#059669] animate-pulse border border-[#0F172A]" />
                <span>Waking up live server...</span>
              </div>
            )}
            <div className="flex gap-4 overflow-hidden">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="nb-card rounded-2xl w-[270px] shrink-0 overflow-hidden animate-pulse"
                >
                  <div className="h-44 bg-[#111112]/10" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 w-3/4 bg-[#111112]/10 rounded" />
                    <div className="h-3 w-1/2 bg-[#111112]/10 rounded" />
                    <div className="h-7 w-1/3 bg-[#111112]/10 rounded-full mt-3" />
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : carouselItems.length > 0 ? (
          <div
            ref={carouselRef}
            className="flex gap-5 overflow-x-auto no-scrollbar pb-4 pt-1 snap-x snap-mandatory"
          >
            {carouselItems.slice(0, 14).map(({ product, shop }, idx) => {
              const photo = resolveProductImage(product);
              const indexLabel = String(idx + 1).padStart(2, "0");
              const discountPct =
                product.offer_price !== null && product.mrp > product.offer_price
                  ? Math.round(
                      ((product.mrp - product.offer_price) / product.mrp) * 100
                    )
                  : null;
              const lower = `${product.name} ${product.category}`.toLowerCase();
              const FallbackIcon =
                lower.includes("notebook") || lower.includes("pen") || lower.includes("stationery") || lower.includes("book")
                  ? BookOpen
                  : lower.includes("milk") || lower.includes("curd") || lower.includes("dairy")
                  ? Milk
                  : lower.includes("tomato") || lower.includes("onion") || lower.includes("coriander") || lower.includes("veg")
                  ? Carrot
                  : lower.includes("bread") || lower.includes("cake") || lower.includes("puff") || lower.includes("bak")
                  ? Cookie
                  : lower.includes("puri") || lower.includes("samosa") || lower.includes("chat") || lower.includes("snack")
                  ? Utensils
                  : lower.includes("atta") || lower.includes("rice") || lower.includes("sugar") || lower.includes("flour")
                  ? Wheat
                  : ShoppingBag;

              return (
                <motion.article
                  key={`${shop.id}-${product.id}`}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.2 }}
                  transition={{
                    duration: 0.38,
                    delay: Math.min(idx * 0.04, 0.24),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                  whileHover={{ y: -6 }}
                  className="group relative rounded-[22px] w-[288px] shrink-0 snap-start bg-white border border-[#E2E2DA] hover:border-[#111111] shadow-[0_2px_12px_rgba(17,17,18,0.04)] hover:shadow-[0_18px_36px_rgba(17,17,18,0.12)] overflow-hidden flex flex-col justify-between transition-colors duration-300"
                >
                  <div>
                    {/* Gallery Photo / Typographic Poster Frame */}
                    <Link
                      href={`/shop/${shop.id}`}
                      className="block relative h-52 bg-[#111112] overflow-hidden"
                    >
                      {photo ? (
                        <img
                          src={photo}
                          alt={product.name}
                          className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110"
                          loading="lazy"
                        />
                      ) : (
                        <div className="relative w-full h-full bg-[#111112] flex flex-col items-center justify-center overflow-hidden p-4">
                          <span className="pointer-events-none select-none font-serif italic text-[68px] leading-none text-white/[0.06] tracking-[-0.04em] absolute -bottom-3 -right-2 whitespace-nowrap">
                            {product.category}
                          </span>
                          <div className="relative z-10 w-16 h-16 rounded-2xl bg-[#D2FF00] text-[#111111] flex items-center justify-center -rotate-6 transition-transform duration-300 group-hover:rotate-0 group-hover:scale-110 shadow-lg">
                            <FallbackIcon className="w-8 h-8" strokeWidth={2} />
                          </div>
                          <span className="relative z-10 mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F5F5F0]/70">
                            {product.category || "Local Item"}
                          </span>
                        </div>
                      )}

                      {/* Subtle dark bottom vignette for pill legibility */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#111112]/80 via-[#111112]/25 to-transparent" />

                      {/* Archive Index Tag (landonorris.com style) */}
                      <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-[#111112]/80 backdrop-blur-md border border-white/15 text-[10px] font-bold tracking-[0.1em] text-[#D2FF00] tabular-nums">
                        {indexLabel}
                      </span>

                      {/* Offer / Discount Pill */}
                      {product.is_festival_special ? (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#D2FF00] text-[#111111] text-[10px] font-extrabold uppercase tracking-[0.08em]">
                          Festival Offer
                        </span>
                      ) : discountPct !== null ? (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-[#D2FF00] text-[#111111] text-[10px] font-extrabold uppercase tracking-[0.08em] tabular-nums">
                          {discountPct}% OFF
                        </span>
                      ) : null}

                      {/* Bottom Status Dot Pill */}
                      <div className="absolute bottom-3 left-3 transition-transform duration-300 group-hover:-translate-y-8">
                        <StockIndicator status={product.effective_status} compact />
                      </div>

                      {/* Kinetic Neon Lime Slide-Up Hover Strip */}
                      <div className="absolute inset-x-0 bottom-0 h-9 bg-[#D2FF00] text-[#111111] px-4 flex items-center justify-between text-[11px] font-extrabold uppercase tracking-[0.1em] translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
                        <span>View shelf</span>
                        <ArrowUpRight className="w-4 h-4" strokeWidth={2.5} />
                      </div>
                    </Link>

                    {/* Editorial Card Body */}
                    <div className="p-4 pb-3">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.09em] text-[#5C5C57]">
                        <span className="truncate">{shop.name}</span>
                        <span className="shrink-0 tabular-nums text-[#111111]">
                          {formatDistance(shop.distance_km)}
                        </span>
                      </div>

                      <h3 className="font-display text-[18px] font-extrabold leading-snug tracking-[-0.02em] text-[#111111] mt-1.5 line-clamp-1">
                        {product.name}
                      </h3>

                      <p className="text-[11px] font-medium text-[#5C5C57] mt-1.5 tabular-nums flex items-center gap-1.5">
                        <Clock className="w-3 h-3" strokeWidth={2.2} />
                        <span>Updated {formatMinutesAgo(product.minutes_since_update)}</span>
                      </p>
                    </div>
                  </div>

                  {/* Price & Reserve Row */}
                  <div className="px-4 pt-2.5 pb-4 border-t border-[#E2E2DA]/80 flex items-center justify-between gap-2">
                    <div className="tabular-nums">
                      {product.offer_price !== null ? (
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[20px] font-extrabold tracking-[-0.02em] text-[#111111]">
                            {formatINR(product.offer_price)}
                          </span>
                          <span className="text-[12px] line-through text-[#5C5C57] font-medium">
                            {formatINR(product.mrp)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[20px] font-extrabold tracking-[-0.02em] text-[#111111]">
                          {formatINR(product.mrp)}
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/shop/${shop.id}`}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#111111] text-[#F5F5F0] text-[11px] font-extrabold uppercase tracking-[0.08em] hover:bg-[#D2FF00] hover:text-[#111111] transition-colors duration-200"
                    >
                      <span>Reserve</span>
                      <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.4} />
                    </Link>
                  </div>
                </motion.article>
              );
            })}
          </div>
        ) : (
          !error && (
            <div className="nb-card rounded-2xl p-8 text-center">
              <p className="font-display text-[18px] font-extrabold text-[#111111]">
                No matching items found right now.
              </p>
              <p className="text-[14px] text-[#111111]/70 mt-1">
                Try clearing your search or picking another category below.
              </p>
              {(debouncedQuery || selectedCategory !== "All") && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setDebouncedQuery("");
                    setSelectedCategory("All");
                  }}
                  className="nb-btn mt-4 px-5 py-2 rounded-full bg-[#D2FF00] text-[#111111] text-[13px] font-extrabold"
                >
                  Reset filters
                </button>
              )}
            </div>
          )
        )}

        {/* Category Filter Strip & Nearby Shops Directory */}
        <div className="mt-12 pt-10 border-t border-[#E2E2DA]/15">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-[24px] sm:text-[30px] font-extrabold tracking-[-0.03em] text-[#111111]">
                {shops.length > 0
                  ? `${shops.length} verified ${shops.length === 1 ? "shop" : "shops"} near you`
                  : "Nearby shops"}
              </h2>
              <p className="text-[13px] font-medium text-[#111111]/70 mt-0.5 tabular-nums">
                {location.hasRealLocation && location.subLabel
                  ? `Sorted from ${location.localityLabel}, ${location.subLabel}`
                  : location.hasRealLocation
                  ? `Sorted from ${location.localityLabel}`
                  : "Sorted by distance to registered storefronts"}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`px-3.5 py-1.5 rounded-full border border-[#E2E2DA] text-[12px] font-extrabold transition-colors shadow-sm ${
                      active
                        ? "bg-[#059669] text-white"
                        : "bg-white text-[#111111] hover:bg-[#D2FF00]"
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {shops.map((shop) => {
              const tint = getCategoryTint(shop.category);
              const isSelected = shop.id === selectedShopId;
              const backdropPhoto =
                (shop.matched_products.length > 0
                  ? resolveProductImage(shop.matched_products[0])
                  : null) || getCategoryBackdrop(shop.category);
              return (
                <article
                  key={shop.id}
                  onMouseEnter={() => setSelectedShopId(shop.id)}
                  className={`group nb-card overflow-hidden rounded-2xl flex flex-col justify-between bg-white transition-transform hover:-translate-y-1 ${
                    isSelected ? "ring-2 ring-[#059669] ring-offset-2 ring-offset-[#F5F5F0]" : ""
                  }`}
                >
                  {/* Top Header Portion — Faded related photo behind name & address */}
                  <div className="relative overflow-hidden p-5 border-b border-[#E2E2DA]">
                    <img
                      src={shop.photo_url || backdropPhoto}
                      alt={shop.name}
                      loading="lazy"
                      className="pointer-events-none absolute inset-0 h-full w-full object-cover scale-105 opacity-60 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110 group-hover:opacity-75"
                    />
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/55 via-white/70 to-white/90"
                    />

                    <div className="relative z-10">
                      <div className="flex items-start justify-between gap-3">
                        <span
                          className={`inline-flex items-center px-2.5 py-1 rounded-full border border-[#E2E2DA] shadow-sm text-[11px] font-extrabold uppercase tracking-[0.06em] ${tint.bg} ${tint.text}`}
                        >
                          {shop.category}
                        </span>

                        <StockIndicator status={shop.primary_status} compact />
                      </div>

                      <h3 className="font-display text-[20px] font-extrabold text-[#111111] mt-3 flex items-center gap-1.5">
                        <span className="truncate">{shop.name}</span>
                        {shop.is_verified && (
                          <CheckCircle2
                            className="w-4 h-4 text-[#10B981] shrink-0"
                            strokeWidth={2.5}
                          />
                        )}
                      </h3>

                      <p className="text-[13px] font-medium text-[#111111]/80 mt-1 line-clamp-1">
                        {shop.address}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 mt-3 text-[11px] font-bold tabular-nums">
                        <span className="px-2.5 py-1 rounded-full bg-white/90 border border-[#E2E2DA] text-[#111111]">
                          {formatDistance(shop.distance_km)}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-white/90 border border-[#E2E2DA] text-[#111111]">
                          Score {shop.reliability_score.toFixed(0)}/100
                        </span>
                        {shop.offers_count > 0 && (
                          <span className="px-2.5 py-1 rounded-full bg-[#EC4899] border border-[#E2E2DA] text-white">
                            {shop.offers_count} promo
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Bottom Body Portion — Clean white surface for items & action */}
                  <div className="p-5 pt-4 bg-white flex-1 flex flex-col justify-between">
                    {shop.matched_products.length > 0 ? (
                      <div className="space-y-1.5">
                        {shop.matched_products.slice(0, 3).map((prod) => (
                          <div
                            key={prod.id}
                            className="flex items-center justify-between gap-2 text-[13px]"
                          >
                            <span className="font-semibold text-[#111111] truncate">
                              {prod.name}
                            </span>
                            <span className="font-extrabold text-[#111111] tabular-nums shrink-0">
                              {formatINR(prod.offer_price ?? prod.mrp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div />
                    )}

                    <div className="mt-5 pt-3 border-t border-[#E2E2DA] flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#111111]/65 tabular-nums">
                        {shop.open_hours}
                      </span>

                      <Link
                        href={`/shop/${shop.id}`}
                        className="nb-btn inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-[#D2FF00] text-[#111111] text-[12px] font-extrabold hover:bg-[#111112] hover:text-white"
                      >
                        <span>See shop</span>
                        <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2.5} />
                      </Link>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </section>

      {/* HOW IT WORKS — Pure White */}
      <section
        id="how-it-works"
        className="bg-white border-t border-[#E2E2DA]"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 sm:py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#E11D48]">
                How it works
              </p>
              <h2 className="font-display text-[30px] sm:text-[40px] font-extrabold tracking-[-0.03em] text-[#111111] mt-1">
                No carts. No delivery fees. Just real stock.
              </h2>
            </div>

            <Link
              href="/vendor/register"
              className="nb-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#D2FF00] text-[#111111] text-[13px] font-extrabold hover:bg-[#059669] hover:text-white self-start md:self-auto"
            >
              <Store className="w-4 h-4" strokeWidth={2.4} />
              <span>List your shop</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2.4} />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="nb-card rounded-2xl p-6 bg-[#F5F5F0]">
              <div className="w-11 h-11 rounded-2xl bg-[#D2FF00] border border-[#E2E2DA] shadow-sm flex items-center justify-center">
                <Search className="w-5 h-5 text-[#111111]" strokeWidth={2.4} />
              </div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#111111]/60 mt-4">
                Step 01
              </p>
              <h3 className="font-display text-[20px] font-extrabold text-[#111111] mt-1">
                Search in your own words
              </h3>
              <p className="text-[14px] font-medium text-[#111111]/75 mt-2 leading-relaxed">
                Type in any language, script, or phonetic spelling. PostGIS
                ranks every matching shelf by real distance.
              </p>
            </div>

            <div className="nb-card rounded-2xl p-6 bg-[#F5F5F0]">
              <div className="w-11 h-11 rounded-2xl bg-[#10B981] border border-[#E2E2DA] shadow-sm flex items-center justify-center">
                <MapPin className="w-5 h-5 text-[#111111]" strokeWidth={2.4} />
              </div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#111111]/60 mt-4">
                Step 02
              </p>
              <h3 className="font-display text-[20px] font-extrabold text-[#111111] mt-1">
                Verify live freshness
              </h3>
              <p className="text-[14px] font-medium text-[#111111]/75 mt-2 leading-relaxed">
                Every item shows its exact update timestamp and expires to
                Unconfirmed automatically if a vendor stops confirming stock.
              </p>
            </div>

            <div className="nb-card rounded-2xl p-6 bg-[#F5F5F0]">
              <div className="w-11 h-11 rounded-2xl bg-[#059669] border border-[#E2E2DA] shadow-sm flex items-center justify-center">
                <MessageCircle className="w-5 h-5 text-white" strokeWidth={2.4} />
              </div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#111111]/60 mt-4">
                Step 03
              </p>
              <h3 className="font-display text-[20px] font-extrabold text-[#111111] mt-1">
                Hold for 15 min on WhatsApp
              </h3>
              <p className="text-[14px] font-medium text-[#111111]/75 mt-2 leading-relaxed">
                Generate a quick pickup code, send the pre-filled WhatsApp ping
                to the shopkeeper, walk over, and pay at the counter.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer — landonorris.com Dark Charcoal & Lime */}
      <footer className="bg-[#111112] text-[#F5F5F0] border-t border-white/[0.08]">
        <div className="max-w-[1400px] mx-auto px-4 sm:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-display text-[20px] font-extrabold uppercase tracking-[-0.03em]">
            <span>localpulse</span>
            <span className="inline-block w-2.5 h-2.5 rounded-full bg-[#D2FF00]" />
            <span className="text-[11px] font-medium normal-case tracking-normal text-[#F5F5F0]/55 ml-2">
              Real-time local inventory &amp; pickup
            </span>
          </div>

          <div className="flex items-center gap-6 text-[11px] font-bold uppercase tracking-[0.1em] text-[#F5F5F0]/75">
            <Link href="/#discover" className="hover:text-[#D2FF00] transition-colors">
              Discover
            </Link>
            <Link href="/vendor/register" className="hover:text-[#D2FF00] transition-colors">
              For shopkeepers
            </Link>
            <Link href="/auth" className="hover:text-[#D2FF00] transition-colors">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
