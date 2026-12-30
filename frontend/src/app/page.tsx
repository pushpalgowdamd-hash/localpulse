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
  Loader2,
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
      <div className="w-full h-full min-h-[420px] rounded-[24px] border border-[#E2E8F0] bg-[#F8FAFC] shadow-sm flex items-center justify-center text-[12px] font-extrabold uppercase tracking-[0.08em] text-[#0F172A]">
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

    if (isListening) {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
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
      const preferredMime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
        ? "audio/webm;codecs=opus"
        : MediaRecorder.isTypeSupported("audio/webm")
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
        const ext = mime.includes("wav") ? "wav" : mime.includes("mp4") ? "mp4" : "webm";
        const blob = new Blob(audioChunksRef.current, { type: mime });
        audioChunksRef.current = [];
        if (blob.size < 200) {
          setVoiceError("Recording was too short. Please try again.");
          return;
        }
        setIsTranscribing(true);
        try {
          const result = await api.transcribeVoice(blob, `voice.${ext}`);
          const englishText = (result.transcript || result.canonical_query || "").trim();
          if (englishText) {
            // Put English transcript directly into search bar to trigger instant <1ms search
            setSearchInput(englishText);
            setDebouncedQuery(englishText);
            if (result.detected_language) {
              setDetectedVoiceLang(`${result.detected_language} → ${englishText}`);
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
  const [searchSubmitCount, setSearchSubmitCount] = useState(0);
  const [isManualSearching, setIsManualSearching] = useState(false);
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
    }, 260);
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
    };
  }, [searchInput]);

  const handleCheckStockSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = null;
    }
    const latestValue = (searchInputRef.current?.value ?? searchInput).trim();
    setSearchInput(latestValue);
    setDebouncedQuery(latestValue);
    setIsManualSearching(true);
    setSearchSubmitCount((c) => c + 1);
  };

  const queryLat = location.lat ?? FALLBACK_QUERY_LAT;
  const queryLng = location.lng ?? FALLBACK_QUERY_LNG;

  const [isSlowLoad, setIsSlowLoad] = useState(false);

  const readCachedNearby = (): {
    shops: ShopSummary[];
    matchedRadiusKm: string | null;
    searchSource: string | null;
    canonicalQuery: string | null;
  } | undefined => {
    if (typeof window === "undefined" || debouncedQuery || selectedCategory !== "All") {
      return undefined;
    }
    try {
      const raw = window.localStorage.getItem("localpulse_cached_shops_v1");
      if (!raw) return undefined;
      const parsed = JSON.parse(raw) as {
        shops?: ShopSummary[];
        matchedRadiusKm?: string | null;
        searchSource?: string | null;
        canonicalQuery?: string | null;
      };
      if (Array.isArray(parsed.shops) && parsed.shops.length > 0) {
        return {
          shops: parsed.shops,
          matchedRadiusKm: parsed.matchedRadiusKm ?? null,
          searchSource: parsed.searchSource ?? null,
          canonicalQuery: parsed.canonicalQuery ?? null,
        };
      }
    } catch {
      // ignore corrupted localStorage cache
    }
    return undefined;
  };

  const { data, isLoading, isFetching, error, refetch } = useQuery<{
    shops: ShopSummary[];
    matchedRadiusKm: string | null;
    searchSource: string | null;
    canonicalQuery: string | null;
  }>({
    queryKey: [
      "nearby-shops",
      queryLat.toFixed(4),
      queryLng.toFixed(4),
      debouncedQuery,
      selectedCategory,
      searchSubmitCount,
    ],
    placeholderData: (prev) => prev ?? readCachedNearby(),
    queryFn: async ({ signal }) => {
      const controller = new AbortController();
      const onParentAbort = () => controller.abort();
      signal.addEventListener("abort", onParentAbort);
      const timeoutId = setTimeout(() => controller.abort("timeout"), 15_000);
      try {
        const result = await api.getNearbyShopsWithMeta(
          {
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
          },
          controller.signal
        );
        if (
          typeof window !== "undefined" &&
          !debouncedQuery &&
          selectedCategory === "All" &&
          result.shops.length > 0
        ) {
          try {
            window.localStorage.setItem(
              "localpulse_cached_shops_v1",
              JSON.stringify(result)
            );
          } catch {
            // ignore quota errors
          }
        }
        return result;
      } catch (err) {
        if (controller.signal.reason === "timeout") {
          const timeoutErr = new Error(
            "Live server is still waking up. Tap Retry to try again."
          );
          console.error("[LocalPulse] Nearby inventory timeout after 15s:", timeoutErr);
          throw timeoutErr;
        }
        if ((err as { name?: string })?.name !== "AbortError") {
          console.error("[LocalPulse] Nearby inventory fetch failed:", err);
        }
        throw err;
      } finally {
        clearTimeout(timeoutId);
        signal.removeEventListener("abort", onParentAbort);
        setIsManualSearching(false);
      }
    },
    staleTime: 2 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 2,
    retryDelay: 3000,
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
    const maxLen = shops.reduce(
      (max, shop) => Math.max(max, shop.matched_products.length),
      0
    );
    // Round-robin across shops so every active shop (including newly added ones)
    // shows up right away in the live carousel instead of being buried after closer shops.
    for (let i = 0; i < maxLen; i += 1) {
      for (const shop of shops) {
        const product = shop.matched_products[i];
        if (product) {
          list.push({ product, shop });
        }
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
    <div className="min-h-[calc(100vh-68px)] bg-white text-slate-900">
      {/* HERO SECTION — Crisp White SaaS + Local Directory */}
      <section className="relative overflow-hidden bg-gradient-to-b from-emerald-50/60 via-white to-slate-50/80 border-b border-slate-200">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-28 right-1/4 w-[480px] h-[480px] rounded-full bg-emerald-100/50 blur-3xl"
        />

        <div className="relative z-10 max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Hero Left */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-6"
            >
              {/* Dynamic Live Locality Pill */}
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200 shadow-sm text-[12px] font-semibold text-slate-700">
                  <span
                    className={`w-2 h-2 rounded-full ${
                      location.hasRealLocation
                        ? "bg-emerald-500 animate-pulse"
                        : "bg-rose-500"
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
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-600 text-white text-[12px] font-semibold hover:bg-emerald-700 shadow-sm transition-colors"
                  >
                    <Crosshair className="w-3.5 h-3.5" strokeWidth={2.2} />
                    <span>Locate me</span>
                  </button>
                )}

                {shops.length > 0 && (
                  <span className="inline-flex items-center px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-[12px] font-semibold tabular-nums">
                    {shops.length} {shops.length === 1 ? "shop" : "shops"} live
                  </span>
                )}
              </div>

              {/* Clean Sans-Serif Headline */}
              <h1 className="font-display text-[42px] sm:text-[54px] lg:text-[62px] font-extrabold leading-[1.06] tracking-[-0.035em] text-slate-900">
                Your street,{" "}
                <span className="text-emerald-600">in stock.</span>
              </h1>

              {/* Location-Agnostic Subtitle */}
              <p className="text-[16px] sm:text-[17px] font-normal text-slate-600 max-w-lg leading-relaxed">
                Browse nearby local shops, check live shelf availability in any
                language by voice or text, and reserve items for a 15-minute
                pickup on WhatsApp.
              </p>

              {/* Search Bar */}
              <form
                onSubmit={handleCheckStockSubmit}
                className="flex flex-col sm:flex-row gap-2.5 max-w-xl"
              >
                <div className="relative flex-1">
                  <Search
                    className="w-4 h-4 text-slate-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
                    strokeWidth={2.2}
                  />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder={
                      isListening
                        ? "Listening... tap mic again when done"
                        : isTranscribing
                        ? "Detecting language & transcribing..."
                        : "Search milk, haalu, curd, jalebi, tomato..."
                    }
                    aria-label="Search nearby stock"
                    className="nb-input w-full h-[50px] py-3 pl-11 pr-20 rounded-xl bg-white text-[14px] font-medium text-slate-900 placeholder:text-slate-400 shadow-sm"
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
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500"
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
                      className={`p-2 rounded-lg border transition-all disabled:opacity-60 ${
                        isListening
                          ? "bg-rose-500 border-rose-500 text-white animate-pulse"
                          : "bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-600 hover:text-white"
                      }`}
                    >
                      {isListening ? (
                        <MicOff className="w-4 h-4" strokeWidth={2.2} />
                      ) : (
                        <Mic className="w-4 h-4" strokeWidth={2.2} />
                      )}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isManualSearching && isFetching}
                  className="h-[50px] px-6 rounded-xl bg-emerald-600 text-white text-[14px] font-semibold shadow-sm hover:bg-emerald-700 disabled:opacity-75 disabled:cursor-wait transition-colors whitespace-nowrap inline-flex items-center justify-center gap-2"
                >
                  {isManualSearching && isFetching ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.4} />
                      <span>Checking...</span>
                    </>
                  ) : (
                    "Check stock"
                  )}
                </button>
              </form>

              {((detectedVoiceLang && !voiceError) ||
                (debouncedQuery &&
                  data?.canonicalQuery &&
                  data.canonicalQuery.toLowerCase() !== debouncedQuery.toLowerCase())) && (
                <div className="flex flex-wrap items-center gap-2">
                  {detectedVoiceLang && !voiceError && (
                    <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-slate-100 border border-slate-200 text-[11px] font-semibold text-slate-700">
                      Detected: {detectedVoiceLang}
                    </span>
                  )}
                  {debouncedQuery &&
                    data?.canonicalQuery &&
                    data.canonicalQuery.toLowerCase() !== debouncedQuery.toLowerCase() && (
                      <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                        Matched: {data.canonicalQuery}
                      </span>
                    )}
                </div>
              )}

              {voiceError && (
                <p className="text-[12px] font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-3.5 py-2 max-w-xl">
                  {voiceError}
                </p>
              )}

              {/* Clickable Local Word Chips */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold text-slate-500 mr-1">
                  Popular:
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
                      className={`px-3 py-1 rounded-full border text-[12px] font-medium transition-all ${
                        isSelected
                          ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                          : "bg-white border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
                      }`}
                    >
                      {term}
                    </button>
                  );
                })}
                {radiusNotice && (
                  <span className="ml-auto text-[12px] font-medium text-emerald-700 tabular-nums">
                    {radiusNotice}
                  </span>
                )}
              </div>
            </motion.div>

            {/* Hero Right — Real 3D MapLibre Geo-Map */}
            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 h-[400px] sm:h-[460px] lg:h-[490px] rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-white"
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

      {/* Clean SaaS Trust Ticker */}
      <div className="bg-slate-50 border-b border-slate-200 overflow-hidden py-3 select-none">
        <div className="flex whitespace-nowrap animate-marquee">
          {[0, 1].map((idx) => (
            <div key={idx} className="flex items-center gap-8 px-4 shrink-0">
              {[
                "Live Shelf Stock",
                "All-Language Search",
                "Voice Assisted",
                "15-Min WhatsApp Hold",
                "Real GPS Distance",
                "Zero Middlemen",
              ].map((item) => (
                <span
                  key={`${idx}-${item}`}
                  className="inline-flex items-center gap-2.5 text-[12px] font-semibold tracking-[0.02em] text-slate-600"
                >
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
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
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.12em] text-[#64748B]">
              <span className="w-2 h-2 rounded-full bg-[#10B981] border border-[#0F172A]" />
              <span>
                {location.hasRealLocation
                  ? `Live shelves near ${location.localityLabel}`
                  : "Live shelves sorted by distance"}
              </span>
            </p>
            <h2 className="text-[32px] sm:text-[42px] leading-[1.05] tracking-[-0.03em] text-[#0F172A] mt-1.5">
              <span className="font-display font-extrabold">What&apos;s good </span>
              <span className="font-display font-extrabold">near you right now.</span>
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => scrollCarousel(-1)}
              aria-label="Scroll left"
              className="nb-btn w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#0F172A] hover:bg-[#10B981]"
            >
              <ChevronLeft className="w-5 h-5" strokeWidth={2.5} />
            </button>
            <button
              type="button"
              onClick={() => scrollCarousel(1)}
              aria-label="Scroll right"
              className="nb-btn w-10 h-10 rounded-full bg-white flex items-center justify-center text-[#0F172A] hover:bg-[#10B981]"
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
              <p className="text-[14px] font-medium text-[#0F172A] mt-1">
                {(error as Error).message}
              </p>
            </div>
            <button
              type="button"
              onClick={() => refetch()}
              className="nb-btn px-4 py-2 rounded-full bg-emerald-600 text-white text-[13px] font-extrabold shrink-0"
            >
              Retry now
            </button>
          </div>
        )}

        {isLoading ? (
          <div className="space-y-4">
            {isSlowLoad && (
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white shadow-sm text-[12px] font-extrabold">
                <span className="w-2.5 h-2.5 rounded-full bg-white animate-pulse" />
                <span>Loading nearby shops...</span>
              </div>
            )}
            <div className="flex gap-4 overflow-hidden">
              {[1, 2, 3, 4].map((n) => (
                <div
                  key={n}
                  className="nb-card rounded-2xl w-[270px] shrink-0 overflow-hidden animate-pulse"
                >
                  <div className="h-44 bg-[#0F172A]/10" />
                  <div className="p-4 space-y-2.5">
                    <div className="h-4 w-3/4 bg-[#0F172A]/10 rounded" />
                    <div className="h-3 w-1/2 bg-[#0F172A]/10 rounded" />
                    <div className="h-7 w-1/3 bg-[#0F172A]/10 rounded-full mt-3" />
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
            {carouselItems.slice(0, 40).map(({ product, shop }, idx) => {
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
                  className="group relative rounded-[22px] w-[288px] shrink-0 snap-start bg-white border border-[#E2E8F0] hover:border-[#0F172A] shadow-[0_2px_12px_rgba(17,17,18,0.04)] hover:shadow-[0_18px_36px_rgba(17,17,18,0.12)] overflow-hidden flex flex-col justify-between transition-colors duration-300"
                >
                  <div>
                    {/* Gallery Photo / Typographic Poster Frame */}
                    <Link
                      href={`/shop/${shop.id}`}
                      className="block relative h-52 bg-[#0F172A] overflow-hidden"
                    >
                      {photo ? (
                        <img
                          src={photo}
                          alt={product.name}
                          className="w-full h-full object-cover transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-110"
                          loading="lazy"
                        />
                      ) : (
                        <div className="relative w-full h-full bg-[#0F172A] flex flex-col items-center justify-center overflow-hidden p-4">
                          <span className="pointer-events-none select-none font-display font-bold text-[68px] leading-none text-white/[0.06] tracking-[-0.04em] absolute -bottom-3 -right-2 whitespace-nowrap">
                            {product.category}
                          </span>
                          <div className="relative z-10 w-16 h-16 rounded-2xl bg-emerald-600 text-white flex items-center justify-center -rotate-6 transition-transform duration-300 group-hover:rotate-0 group-hover:scale-110 shadow-lg">
                            <FallbackIcon className="w-8 h-8" strokeWidth={2} />
                          </div>
                          <span className="relative z-10 mt-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#F8FAFC]/70">
                            {product.category || "Local Item"}
                          </span>
                        </div>
                      )}

                      {/* Subtle dark bottom vignette for pill legibility */}
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#0F172A]/80 via-[#0F172A]/25 to-transparent" />

                      {/* Archive Index Tag (landonorris.com style) */}
                      <span className="absolute top-3 right-3 px-2 py-0.5 rounded-full bg-[#0F172A]/80 backdrop-blur-md border border-white/15 text-[10px] font-bold tracking-[0.1em] text-[#10B981] tabular-nums">
                        {indexLabel}
                      </span>

                      {/* Offer / Discount Pill */}
                      {product.is_festival_special ? (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-[0.08em]">
                          Festival Offer
                        </span>
                      ) : discountPct !== null ? (
                        <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-[10px] font-extrabold uppercase tracking-[0.08em] tabular-nums">
                          {discountPct}% OFF
                        </span>
                      ) : null}

                      {/* Bottom Status Dot Pill */}
                      <div className="absolute bottom-3 left-3 transition-transform duration-300 group-hover:-translate-y-8">
                        <StockIndicator status={product.effective_status} compact />
                      </div>

                      {/* Kinetic Neon Lime Slide-Up Hover Strip */}
                      <div className="absolute inset-x-0 bottom-0 h-9 bg-emerald-600 text-white px-4 flex items-center justify-between text-[11px] font-extrabold uppercase tracking-[0.1em] translate-y-full group-hover:translate-y-0 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]">
                        <span>View shelf</span>
                        <ArrowUpRight className="w-4 h-4" strokeWidth={2.5} />
                      </div>
                    </Link>

                    {/* Editorial Card Body */}
                    <div className="p-4 pb-3">
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.09em] text-[#64748B]">
                        <span className="truncate">{shop.name}</span>
                        <span className="shrink-0 tabular-nums text-[#0F172A]">
                          {formatDistance(shop.distance_km)}
                        </span>
                      </div>

                      <h3 className="font-display text-[18px] font-extrabold leading-snug tracking-[-0.02em] text-[#0F172A] mt-1.5 line-clamp-1">
                        {product.name}
                      </h3>

                      <p className="text-[11px] font-medium text-[#64748B] mt-1.5 tabular-nums flex items-center gap-1.5">
                        <Clock className="w-3 h-3" strokeWidth={2.2} />
                        <span>Updated {formatMinutesAgo(product.minutes_since_update)}</span>
                      </p>
                    </div>
                  </div>

                  {/* Price & Reserve Row */}
                  <div className="px-4 pt-2.5 pb-4 border-t border-[#E2E8F0]/80 flex items-center justify-between gap-2">
                    <div className="tabular-nums">
                      {product.offer_price !== null ? (
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[20px] font-extrabold tracking-[-0.02em] text-[#0F172A]">
                            {formatINR(product.offer_price)}
                          </span>
                          <span className="text-[12px] line-through text-[#64748B] font-medium">
                            {formatINR(product.mrp)}
                          </span>
                        </div>
                      ) : (
                        <span className="text-[20px] font-extrabold tracking-[-0.02em] text-[#0F172A]">
                          {formatINR(product.mrp)}
                        </span>
                      )}
                    </div>

                    <Link
                      href={`/shop/${shop.id}`}
                      className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#0F172A] text-[#F8FAFC] text-[11px] font-extrabold uppercase tracking-[0.08em] hover:bg-[#10B981] hover:text-[#0F172A] transition-colors duration-200"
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
              <p className="font-display text-[18px] font-extrabold text-[#0F172A]">
                No matching items found right now.
              </p>
              <p className="text-[14px] text-[#0F172A]/70 mt-1">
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
                  className="nb-btn mt-4 px-5 py-2 rounded-full bg-emerald-600 text-white text-[13px] font-extrabold"
                >
                  Reset filters
                </button>
              )}
            </div>
          )
        )}

        {/* Category Filter Strip & Nearby Shops Directory */}
        <div id="directory" className="mt-12 pt-10 border-t border-slate-200 scroll-mt-20">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
            <div>
              <h2 className="font-display text-[24px] sm:text-[30px] font-extrabold tracking-[-0.03em] text-slate-900">
                {shops.length > 0
                  ? `${shops.length} verified ${shops.length === 1 ? "shop" : "shops"} near you`
                  : "Nearby shops"}
              </h2>
              <p className="text-[13px] font-medium text-slate-500 mt-0.5 tabular-nums">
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
                    className={`px-3.5 py-1.5 rounded-full border text-[12px] font-semibold transition-colors ${
                      active
                        ? "bg-emerald-600 border-emerald-600 text-white shadow-sm"
                        : "bg-white border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700"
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
                    isSelected ? "ring-2 ring-[#059669] ring-offset-2 ring-offset-[#F8FAFC]" : ""
                  }`}
                >
                  {/* Top Header Portion — Faded related photo behind name & address */}
                  <div className="relative overflow-hidden p-5 border-b border-[#E2E8F0]">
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
                          className={`inline-flex items-center px-2.5 py-1 rounded-full border border-[#E2E8F0] shadow-sm text-[11px] font-extrabold uppercase tracking-[0.06em] ${tint.bg} ${tint.text}`}
                        >
                          {shop.category}
                        </span>

                        <StockIndicator status={shop.primary_status} compact />
                      </div>

                      <h3 className="font-display text-[20px] font-extrabold text-[#0F172A] mt-3 flex items-center gap-1.5">
                        <span className="truncate">{shop.name}</span>
                        {shop.is_verified && (
                          <CheckCircle2
                            className="w-4 h-4 text-[#10B981] shrink-0"
                            strokeWidth={2.5}
                          />
                        )}
                      </h3>

                      <p className="text-[13px] font-medium text-[#0F172A]/80 mt-1 line-clamp-1">
                        {shop.address}
                      </p>

                      <div className="flex flex-wrap items-center gap-2 mt-3 text-[11px] font-bold tabular-nums">
                        <span className="px-2.5 py-1 rounded-full bg-white/90 border border-[#E2E8F0] text-[#0F172A]">
                          {formatDistance(shop.distance_km)}
                        </span>
                        <span className="px-2.5 py-1 rounded-full bg-white/90 border border-[#E2E8F0] text-[#0F172A]">
                          Score {shop.reliability_score.toFixed(0)}/100
                        </span>
                        {shop.offers_count > 0 && (
                          <span className="px-2.5 py-1 rounded-full bg-[#EC4899] border border-[#E2E8F0] text-white">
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
                            <span className="font-semibold text-[#0F172A] truncate">
                              {prod.name}
                            </span>
                            <span className="font-extrabold text-[#0F172A] tabular-nums shrink-0">
                              {formatINR(prod.offer_price ?? prod.mrp)}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div />
                    )}

                    <div className="mt-5 pt-3 border-t border-[#E2E8F0] flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-[#0F172A]/65 tabular-nums">
                        {shop.open_hours}
                      </span>

                      <Link
                        href={`/shop/${shop.id}`}
                        className="nb-btn inline-flex items-center gap-1 px-3.5 py-1.5 rounded-full bg-emerald-600 text-white text-[12px] font-extrabold hover:bg-[#0F172A] hover:text-white"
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
        className="bg-white border-t border-[#E2E8F0]"
      >
        <div className="max-w-[1360px] mx-auto px-4 sm:px-8 py-14 sm:py-16">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.1em] text-[#E11D48]">
                How it works
              </p>
              <h2 className="font-display text-[30px] sm:text-[40px] font-extrabold tracking-[-0.03em] text-[#0F172A] mt-1">
                No carts. No delivery fees. Just real stock.
              </h2>
            </div>

            <Link
              href="/vendor/register"
              className="nb-btn inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-emerald-600 text-white text-[13px] font-extrabold hover:bg-[#059669] hover:text-white self-start md:self-auto"
            >
              <Store className="w-4 h-4" strokeWidth={2.4} />
              <span>List your shop</span>
              <ArrowRight className="w-4 h-4" strokeWidth={2.4} />
            </Link>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="nb-card rounded-2xl p-6 bg-[#F8FAFC]">
              <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white shadow-sm flex items-center justify-center">
                <Search className="w-5 h-5 text-[#0F172A]" strokeWidth={2.4} />
              </div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#0F172A]/60 mt-4">
                Step 01
              </p>
              <h3 className="font-display text-[20px] font-extrabold text-[#0F172A] mt-1">
                Search in your own words
              </h3>
              <p className="text-[14px] font-medium text-[#0F172A]/75 mt-2 leading-relaxed">
                Type in any language, script, or phonetic spelling. PostGIS
                ranks every matching shelf by real distance.
              </p>
            </div>

            <div className="nb-card rounded-2xl p-6 bg-[#F8FAFC]">
              <div className="w-11 h-11 rounded-2xl bg-emerald-600 text-white shadow-sm flex items-center justify-center">
                <MapPin className="w-5 h-5 text-[#0F172A]" strokeWidth={2.4} />
              </div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#0F172A]/60 mt-4">
                Step 02
              </p>
              <h3 className="font-display text-[20px] font-extrabold text-[#0F172A] mt-1">
                Verify live freshness
              </h3>
              <p className="text-[14px] font-medium text-[#0F172A]/75 mt-2 leading-relaxed">
                Every item shows its exact update timestamp and expires to
                Unconfirmed automatically if a vendor stops confirming stock.
              </p>
            </div>

            <div className="nb-card rounded-2xl p-6 bg-[#F8FAFC]">
              <div className="w-11 h-11 rounded-2xl bg-[#059669] border border-[#E2E8F0] shadow-sm flex items-center justify-center">
                <MessageCircle className="w-5 h-5 text-white" strokeWidth={2.4} />
              </div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-[#0F172A]/60 mt-4">
                Step 03
              </p>
              <h3 className="font-display text-[20px] font-extrabold text-[#0F172A] mt-1">
                Hold for 15 min on WhatsApp
              </h3>
              <p className="text-[14px] font-medium text-[#0F172A]/75 mt-2 leading-relaxed">
                Generate a quick pickup code, send the pre-filled WhatsApp ping
                to the shopkeeper, walk over, and pay at the counter.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Footer — Crisp SaaS White/Slate Footer */}
      <footer className="bg-slate-50 text-slate-900 border-t border-slate-200">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 lg:px-8 py-10 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 font-display text-[18px] font-extrabold tracking-[-0.03em]">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-emerald-600 text-white text-[12px]">
              L
            </span>
            <span>
              Local<span className="text-emerald-600">Pulse</span>
            </span>
            <span className="text-[12px] font-medium text-slate-500 ml-2">
              Live local directory &amp; inventory
            </span>
          </div>

          <div className="flex items-center gap-6 text-[13px] font-semibold text-slate-600">
            <Link href="/#directory" className="hover:text-emerald-600 transition-colors">
              Directory
            </Link>
            <Link href="/vendor/register" className="hover:text-emerald-600 transition-colors">
              For Vendors
            </Link>
            <Link href="/auth" className="hover:text-emerald-600 transition-colors">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
