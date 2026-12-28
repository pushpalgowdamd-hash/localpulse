"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BarChart3,
  Check,
  ExternalLink,
  MessageSquare,
  Mic,
  MicOff,
  Phone,
  Plus,
  Send,
  Store,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { StockIndicator } from "@/components/StockIndicator";
import { VendorProductRow } from "@/components/VendorProductRow";
import { useAuth } from "@/contexts/AuthContext";
import {
  api,
  formatDisplayPhone,
  isValidIndianPhone,
  normalizeIndianMobile,
} from "@/lib/api";
import type {
  CreateProductPayload,
  ShopDetail,
  WhatsappWebhookResponse,
} from "@/lib/types";

const QUICK_CHIPS = [
  "curd, 2 packets left",
  "Amul butter out",
  "haalu restocked 10",
  "samosa out",
];

function VendorConsoleContent() {
  const { user } = useAuth();
  const shopId = user?.shop_id || "";
  const queryClient = useQueryClient();

  const [toast, setToast] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);

  const [waMessage, setWaMessage] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const [lastWebhookReply, setLastWebhookReply] =
    useState<WhatsappWebhookResponse | null>(null);

  const toggleVoiceInput = () => {
    setVoiceError(null);
    if (isListening && recognitionRef.current) {
      recognitionRef.current.stop();
      setIsListening(false);
      return;
    }

    const SpeechRecognitionAPI =
      typeof window !== "undefined"
        ? (
            window as unknown as {
              SpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                onerror: ((e: { error: string }) => void) | null;
                onend: (() => void) | null;
                start: () => void;
                stop: () => void;
              };
              webkitSpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                onerror: ((e: { error: string }) => void) | null;
                onend: (() => void) | null;
                start: () => void;
                stop: () => void;
              };
            }
          ).SpeechRecognition ||
          (
            window as unknown as {
              webkitSpeechRecognition?: new () => {
                lang: string;
                interimResults: boolean;
                maxAlternatives: number;
                onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
                onerror: ((e: { error: string }) => void) | null;
                onend: (() => void) | null;
                start: () => void;
                stop: () => void;
              };
            }
          ).webkitSpeechRecognition
        : undefined;

    if (!SpeechRecognitionAPI) {
      setVoiceError("Voice input is not supported in this browser. Try Chrome or Edge.");
      return;
    }

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = typeof navigator !== "undefined" && navigator.language ? navigator.language : "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const raw = event.results?.[0]?.[0]?.transcript?.trim() ?? "";
      const transcript = raw.replace(/[.,!?।॥\s]+$/g, "").trim();
      if (transcript) {
        setWaMessage(transcript);
      }
      setIsListening(false);
    };

    recognition.onerror = (event) => {
      setIsListening(false);
      if (event.error === "not-allowed") {
        setVoiceError("Microphone permission denied. Allow mic access to use voice input.");
      } else if (event.error !== "aborted") {
        setVoiceError("Could not hear clearly. Please try again.");
      }
    };

    recognition.onend = () => {
      setIsListening(false);
    };

    recognitionRef.current = recognition;
    try {
      setIsListening(true);
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError("Could not start microphone. Please check browser permissions.");
    }
  };

  const [phoneInput, setPhoneInput] = useState("");
  const [phoneError, setPhoneError] = useState<string | null>(null);

  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Dairy");
  const [newBrand, setNewBrand] = useState("");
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

  useEffect(() => {
    if (shopDetail?.whatsapp_number) {
      const norm = normalizeIndianMobile(shopDetail.whatsapp_number);
      setPhoneInput(norm ? norm.slice(2) : "");
    }
  }, [shopDetail?.whatsapp_number]);

  const savePhoneMutation = useMutation({
    mutationFn: (phone: string) => api.updateShopWhatsapp(shopId, phone),
    onSuccess: (updated) => {
      queryClient.setQueryData(["vendor-shop-detail", shopId], updated);
      queryClient.invalidateQueries({ queryKey: ["nearby-shops"] });
      setPhoneError(null);
      showToast(`Saved Shop WhatsApp: ${formatDisplayPhone(updated.whatsapp_number)}`);
    },
    onError: (err) => {
      setPhoneError((err as Error).message || "Could not save phone number.");
    },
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
        queryClient.setQueryData<ShopDetail>(["vendor-shop-detail", shopId], {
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
        });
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
        `Confirmed ${res.confirmed_count} products. Reliability: ${res.reliability_score.toFixed(1)}`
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
      setNewBrand("");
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
        const srcTag = res.parser_source ? ` [${res.parser_source}]` : "";
        showToast(`${res.bot_reply}${srcTag}`);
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
      brand: newBrand.trim() || null,
      mrp: mrpVal,
      offer_price: offerVal,
      is_festival_special: newIsFestival,
      stock_status: "IN_STOCK",
      ttl_hours: newTtl,
    });
  };

  if (!shopId) {
    return (
      <div className="min-h-[calc(100vh-72px)] bg-[#F8FAFC] px-4 py-12">
        <div className="max-w-3xl mx-auto lp-panel rounded-2xl p-8 text-center">
          <Store className="w-8 h-8 text-[#0F172A] mx-auto" strokeWidth={2} />
          <h1 className="font-display text-[22px] font-extrabold text-[#0F172A] mt-3">
            No shop linked to your vendor account yet
          </h1>
          <p className="text-[14px] text-[#0F172A]/70 mt-1">
            Complete the 3-step shop onboarding to manage live stock and analytics.
          </p>
          <Link
            href="/vendor/register"
            className="lp-btn mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#059669] text-white text-[13px] font-bold"
          >
            Register your shop
          </Link>
        </div>
      </div>
    );
  }

  const products = shopDetail?.products || [];
  const counts = {
    inStock: products.filter((p) => p.effective_status === "IN_STOCK").length,
    lowStock: products.filter((p) => p.effective_status === "LOW_STOCK").length,
    outOfStock: products.filter((p) => p.effective_status === "OUT_OF_STOCK").length,
    unconfirmed: products.filter((p) => p.effective_status === "UNCONFIRMED").length,
  };

  return (
    <div className="min-h-[calc(100vh-68px)] bg-slate-50 text-slate-900 flex flex-col lg:flex-row">
      {/* Sleek Left Sidebar Dashboard Navigation */}
      <aside className="lg:w-64 lg:shrink-0 bg-white border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-sm">
              <Store className="w-4 h-4" strokeWidth={2.2} />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-emerald-600">
                Vendor Workspace
              </p>
              <p className="text-[14px] font-bold text-slate-900 truncate">
                {shopDetail ? shopDetail.name : "Loading..."}
              </p>
            </div>
          </div>
          {shopDetail && (
            <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold">
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-full border ${
                  shopDetail.is_verified
                    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                    : "bg-amber-50 border-amber-200 text-amber-700"
                }`}
              >
                {shopDetail.is_verified ? "Verified" : "Pending"}
              </span>
              <span className="text-slate-500 tabular-nums">
                Score {shopDetail.reliability_score.toFixed(0)}/100
              </span>
            </div>
          )}
        </div>

        <nav className="p-3 flex lg:flex-col gap-1 overflow-x-auto no-scrollbar">
          <a
            href="#quick-update"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 whitespace-nowrap transition-colors"
          >
            <MessageSquare className="w-4 h-4 text-emerald-600" strokeWidth={2} />
            <span>Quick Update</span>
          </a>
          <a
            href="#shop-contact"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 whitespace-nowrap transition-colors"
          >
            <Phone className="w-4 h-4 text-slate-500" strokeWidth={2} />
            <span>Portfolio &amp; Contact</span>
          </a>
          <a
            href="#stock-list"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold bg-emerald-50 text-emerald-800 whitespace-nowrap"
          >
            <Store className="w-4 h-4 text-emerald-600" strokeWidth={2} />
            <span>Inventory ({products.length})</span>
          </a>
          <Link
            href="/analytics"
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-700 hover:bg-emerald-50 hover:text-emerald-700 whitespace-nowrap transition-colors"
          >
            <BarChart3 className="w-4 h-4 text-slate-500" strokeWidth={2} />
            <span>Business Analytics</span>
          </Link>
          <Link
            href={`/shop/${shopId}`}
            className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] font-semibold text-slate-700 hover:bg-slate-100 whitespace-nowrap transition-colors"
          >
            <ExternalLink className="w-4 h-4 text-slate-500" strokeWidth={2} />
            <span>View Public Shop</span>
          </Link>
        </nav>

        <div className="hidden lg:block mt-auto p-4 border-t border-slate-100 space-y-3">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-emerald-50 border border-emerald-100 py-2">
              <p className="text-[16px] font-extrabold text-emerald-700 tabular-nums leading-none">
                {counts.inStock}
              </p>
              <p className="text-[10px] font-semibold text-emerald-600 mt-1">In</p>
            </div>
            <div className="rounded-lg bg-amber-50 border border-amber-100 py-2">
              <p className="text-[16px] font-extrabold text-amber-700 tabular-nums leading-none">
                {counts.lowStock}
              </p>
              <p className="text-[10px] font-semibold text-amber-600 mt-1">Low</p>
            </div>
            <div className="rounded-lg bg-rose-50 border border-rose-100 py-2">
              <p className="text-[16px] font-extrabold text-rose-700 tabular-nums leading-none">
                {counts.outOfStock}
              </p>
              <p className="text-[10px] font-semibold text-rose-600 mt-1">Out</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="w-full inline-flex items-center justify-center gap-1.5 h-10 px-4 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold hover:bg-emerald-700 shadow-sm transition-colors"
          >
            <Plus className="w-4 h-4" strokeWidth={2.3} />
            Add Product
          </button>
        </div>
      </aside>

      {/* Main Dashboard Content */}
      <div className="flex-1 min-w-0 px-4 sm:px-8 py-7 max-w-5xl">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-emerald-600">
              Portfolio &amp; Stock Console
            </p>
            <h1 className="font-display text-[26px] sm:text-[30px] font-extrabold tracking-[-0.025em] text-slate-900 mt-0.5">
              {shopDetail ? shopDetail.name : "Loading shop..."}
            </h1>
            {shopDetail && (
              <p className="text-[13px] font-medium text-slate-500 mt-0.5">
                Owner: {shopDetail.owner_name} · {shopDetail.category}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="lg:hidden inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-white border border-slate-200 text-[13px] font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Plus className="w-4 h-4" strokeWidth={2.3} />
              Add Item
            </button>
            <button
              type="button"
              disabled={confirmAllMutation.isPending}
              onClick={() => confirmAllMutation.mutate()}
              className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-emerald-600 text-white text-[13px] font-semibold shadow-sm hover:bg-emerald-700 disabled:opacity-50 transition-colors"
            >
              <Check className="w-4 h-4" strokeWidth={2.5} />
              {confirmAllMutation.isPending ? "Confirming..." : "Confirm All Stock"}
            </button>
          </div>
        </div>

        {detailError && (
          <div className="mb-5 rounded-xl p-4 bg-rose-50 border border-rose-200 text-[13px] font-semibold text-rose-700">
            {(detailErrObj as Error).message}
          </div>
        )}

        {/* Shop WhatsApp / Mobile Number */}
        <section id="shop-contact" className="lp-panel rounded-xl p-4 sm:p-5 mb-5 scroll-mt-20">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setPhoneError(null);
              const norm = normalizeIndianMobile(phoneInput);
              if (!norm) {
                setPhoneError("Enter a valid 10-digit Indian mobile number (starting with 6–9).");
                return;
              }
              savePhoneMutation.mutate(norm);
            }}
            className="flex flex-col md:flex-row md:items-end justify-between gap-3"
          >
            <div className="flex-1 min-w-0">
              <label
                htmlFor="vendor-whatsapp-input"
                className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]"
              >
                <Phone className="w-3.5 h-3.5 text-[#10B981]" strokeWidth={2.2} />
                <span>Shop WhatsApp / Mobile Number</span>
                {shopDetail && !isValidIndianPhone(shopDetail.whatsapp_number) && (
                  <span className="px-2 py-0.5 rounded bg-[#FEF3C7] border border-[#0F172A]/40 text-[10px] font-bold text-[#92400E]">
                    Not set
                  </span>
                )}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="h-10 px-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] inline-flex items-center text-[13px] font-bold text-[#0F172A] tabular-nums shrink-0">
                  +91
                </span>
                <input
                  id="vendor-whatsapp-input"
                  type="tel"
                  value={phoneInput}
                  onChange={(e) => {
                    setPhoneInput(e.target.value);
                    setPhoneError(null);
                  }}
                  placeholder="98XXXXXXXX (10-digit mobile)"
                  className="lp-input flex-1 h-10 px-3.5 rounded-lg text-[13px] font-semibold tabular-nums"
                />
              </div>
              {phoneError && (
                <p className="text-[11px] font-bold text-[#B91C1C] mt-1">
                  {phoneError}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={savePhoneMutation.isPending || !shopId}
              className="lp-btn h-10 px-4 rounded-lg bg-[#059669] text-white text-[13px] font-bold hover:bg-[#10B981] hover:text-[#0F172A] disabled:opacity-40 whitespace-nowrap"
            >
              {savePhoneMutation.isPending ? "Saving..." : "Save Number"}
            </button>
          </form>
        </section>

        {/* Top Bar: Quick Text Stock Update */}
        <section id="quick-update" className="lp-panel rounded-xl overflow-hidden mb-6 scroll-mt-20">
          <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#10B981]" strokeWidth={2.2} />
              <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#0F172A]">
                Quick Text Stock Update
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#0F172A]/60">
              Powered by Gemini 3.5 Flash-Lite
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (waMessage.trim()) webhookMutation.mutate(waMessage.trim());
              }}
              className="flex flex-col sm:flex-row gap-2.5"
            >
              <div className="relative flex-1 flex items-center">
                <input
                  type="text"
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  placeholder={
                    isListening
                      ? "Listening... speak your stock update"
                      : 'Type or speak any stock update (e.g. "curd, 2 packets left", "haalu out")'
                  }
                  className="lp-input w-full h-10 pl-3.5 pr-11 rounded-lg text-[13px] font-medium"
                />
                <button
                  type="button"
                  onClick={toggleVoiceInput}
                  aria-label={isListening ? "Stop voice input" : "Speak stock update"}
                  title={isListening ? "Stop listening" : "Speak stock update"}
                  className={`absolute right-1.5 p-1.5 rounded-md border border-[#E2E8F0] transition-all ${
                    isListening
                      ? "bg-[#E11D48] text-white animate-pulse"
                      : "bg-[#F8FAFC] text-[#0F172A] hover:bg-[#10B981]"
                  }`}
                >
                  {isListening ? (
                    <MicOff className="w-3.5 h-3.5" strokeWidth={2.4} />
                  ) : (
                    <Mic className="w-3.5 h-3.5" strokeWidth={2.4} />
                  )}
                </button>
              </div>
              <button
                type="submit"
                disabled={!waMessage.trim() || webhookMutation.isPending}
                className="lp-btn h-10 px-4 rounded-lg bg-[#059669] text-white text-[13px] font-bold hover:bg-[#0F172A] inline-flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
              >
                <Send className="w-3.5 h-3.5" strokeWidth={2.2} />
                {webhookMutation.isPending ? "Parsing..." : "Send Update"}
              </button>

              {(() => {
                const validWa = normalizeIndianMobile(shopDetail?.whatsapp_number);
                const encoded = encodeURIComponent(waMessage.trim() || "Stock update");
                if (validWa) {
                  return (
                    <a
                      href={`https://wa.me/${validWa}?text=${encoded}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lp-btn h-10 px-4 rounded-lg bg-emerald-600 text-white text-[13px] font-bold hover:bg-[#0F172A] hover:text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                    >
                      <span>Send via WhatsApp</span>
                      <ExternalLink className="w-3.5 h-3.5" strokeWidth={2.2} />
                    </a>
                  );
                }
                return (
                  <button
                    type="button"
                    disabled
                    title="Save a valid 10-digit WhatsApp number above first"
                    className="h-10 px-4 rounded-lg border border-[#E2E8F0]/25 bg-[#E5E7EB] text-[#0F172A]/45 text-[13px] font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                  >
                    <span>Send via WhatsApp</span>
                  </button>
                );
              })()}
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#0F172A]/55 mr-1">
                Examples:
              </span>
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setWaMessage(chip)}
                  className="px-2.5 py-1 rounded-md border border-[#0F172A]/35 bg-[#F8FAFC] text-[11px] font-semibold text-[#0F172A] hover:border-[#0F172A] hover:bg-[#10B981]/50"
                >
                  {chip}
                </button>
              ))}
            </div>

            {lastWebhookReply && (
              <div className="p-3 rounded-lg bg-[#D1FAE5] border border-[#E2E8F0] text-[12px] font-semibold text-[#0F172A] flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="font-bold mr-1">Bot:</strong>
                  {lastWebhookReply.bot_reply}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white border border-[#0F172A]/40 text-[#0F172A]/75">
                    {lastWebhookReply.ai_source || lastWebhookReply.parser_source || "gemini-3.5-flash-lite"}
                  </span>
                  {lastWebhookReply.parsed_status && (
                    <StockIndicator status={lastWebhookReply.parsed_status} compact />
                  )}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Compact Status KPI Strip */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
          <div className="lp-panel rounded-xl p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#047857]">
              In Stock
            </p>
            <p className="font-display text-[26px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              {counts.inStock}
            </p>
          </div>
          <div className="lp-panel rounded-xl p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#92400E]">
              Low Stock
            </p>
            <p className="font-display text-[26px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              {counts.lowStock}
            </p>
          </div>
          <div className="lp-panel rounded-xl p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#B91C1C]">
              Out of Stock
            </p>
            <p className="font-display text-[26px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              {counts.outOfStock}
            </p>
          </div>
          <div className="lp-panel rounded-xl p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/60">
              Unconfirmed
            </p>
            <p className="font-display text-[26px] font-extrabold text-[#0F172A] tabular-nums mt-0.5">
              {counts.unconfirmed}
            </p>
          </div>
        </div>

        {/* Inventory Rows */}
        <section id="stock-list" className="lp-panel rounded-xl overflow-hidden scroll-mt-20">
          <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-between">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#0F172A]">
              Catalog Inventory ({products.length} items)
            </h2>
            <span className="text-[11px] font-semibold text-[#0F172A]/55">
              One-tap status updates
            </span>
          </div>

          <div className="divide-y divide-[#0F172A]/15">
            {detailLoading ? (
              <div className="p-8 text-[13px] font-semibold text-[#0F172A]/60">
                Loading live inventory...
              </div>
            ) : products.length === 0 ? (
              <div className="p-8 text-[13px] font-semibold text-[#0F172A]/60">
                No products listed yet. Click &ldquo;Add Item&rdquo; to publish your first product.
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
        </section>

        {/* Recent WhatsApp Logs */}
        <section className="mt-6 lp-panel rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-[#F8FAFC] border-b border-[#E2E8F0]">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#0F172A]">
              Recent WhatsApp Update Log
            </h2>
          </div>
          {logsLoading ? (
            <div className="p-5 text-[12px] text-[#0F172A]/60">Loading logs...</div>
          ) : waLogs.length === 0 ? (
            <div className="p-5 text-[12px] text-[#0F172A]/60">
              No WhatsApp updates recorded for this shop yet.
            </div>
          ) : (
            <div className="divide-y divide-[#0F172A]/10">
              {waLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#0F172A]">
                      &ldquo;{log.raw_message}&rdquo;
                    </span>
                    <span className="text-[#0F172A]/65 ml-2">
                      &rarr; {log.bot_reply}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    {log.parser_source && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#F8FAFC] border border-[#0F172A]/30 text-[#0F172A]/70">
                        {log.parser_source}
                      </span>
                    )}
                    {log.parsed_status && (
                      <StockIndicator status={log.parsed_status} compact />
                    )}
                    <span className="text-[11px] text-[#0F172A]/55">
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
        </section>
      </div>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-6 right-6 z-50 bg-[#059669] text-white border border-[#E2E8F0] shadow-[3px_3px_0px_#EFF6FF] px-4 py-2.5 rounded-lg text-[13px] font-bold">
          {toast}
        </div>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="lp-panel rounded-2xl bg-white w-full max-w-md p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#059669]">
                  Catalog Addition
                </p>
                <h2 className="font-display text-[20px] font-extrabold text-[#0F172A] mt-0.5">
                  Add Product or Offer
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg border border-[#E2E8F0] hover:bg-[#10B981]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={2.2} />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                  Product Name *
                </label>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Amul Butter 100g"
                  className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                    Category
                  </label>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold"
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                    Brand (Optional)
                  </label>
                  <input
                    type="text"
                    value={newBrand}
                    onChange={(e) => setNewBrand(e.target.value)}
                    placeholder="e.g. Amul"
                    className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                    MRP (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    value={newMrp}
                    onChange={(e) => setNewMrp(e.target.value)}
                    className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold tabular-nums"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                    Offer (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min={1}
                    value={newOfferPrice}
                    onChange={(e) => setNewOfferPrice(e.target.value)}
                    className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#0F172A]/70">
                    TTL (hrs)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={168}
                    value={newTtl}
                    onChange={(e) => setNewTtl(Number(e.target.value) || 24)}
                    className="lp-input mt-1 w-full h-10 px-3 rounded-lg text-[13px] font-semibold tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 p-3 rounded-lg bg-[#F8FAFC] border border-[#E2E8F0] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsFestival}
                  onChange={(e) => setNewIsFestival(e.target.checked)}
                  className="accent-[#EFF6FF]"
                />
                <span className="text-[13px] font-bold text-[#0F172A]">
                  Mark as Festival Offer
                </span>
              </label>

              {createProductMutation.isError && (
                <p className="text-[12px] font-bold text-[#B91C1C]">
                  {(createProductMutation.error as Error).message}
                </p>
              )}

              <button
                type="submit"
                disabled={createProductMutation.isPending}
                className="lp-btn w-full py-2.5 rounded-lg bg-[#059669] text-white text-[13px] font-bold hover:bg-[#10B981] hover:text-[#0F172A] disabled:opacity-50"
              >
                {createProductMutation.isPending ? "Saving..." : "Add to Catalog"}
              </button>
            </form>
          </div>
        </div>
      )}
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
