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
      <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] px-4 py-12">
        <div className="max-w-3xl mx-auto lp-panel rounded-2xl p-8 text-center">
          <Store className="w-8 h-8 text-[#18132B] mx-auto" strokeWidth={2} />
          <h1 className="font-display text-[22px] font-extrabold text-[#18132B] mt-3">
            No shop linked to your vendor account yet
          </h1>
          <p className="text-[14px] text-[#18132B]/70 mt-1">
            Complete the 3-step shop onboarding to manage live stock and analytics.
          </p>
          <Link
            href="/vendor/register"
            className="lp-btn mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2B50EC] text-white text-[13px] font-bold"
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
    <div className="min-h-[calc(100vh-72px)] bg-[#FFF8EB] text-[#18132B]">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 py-8">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#2B50EC]">
              Vendor Stock Console
            </p>
            <div className="flex items-center gap-3 flex-wrap mt-1">
              <h1 className="font-display text-[28px] sm:text-[32px] font-extrabold tracking-[-0.02em] text-[#18132B]">
                {shopDetail ? shopDetail.name : "Loading shop..."}
              </h1>
              {shopDetail && (
                <span className="px-2.5 py-0.5 rounded-md bg-white border-[1.5px] border-[#18132B] text-[11px] font-bold text-[#18132B]">
                  {shopDetail.is_verified ? "Verified" : "Pending Approval"}
                </span>
              )}
            </div>
            {shopDetail && (
              <p className="text-[13px] font-medium text-[#18132B]/65 mt-0.5">
                Owner: {shopDetail.owner_name} · {shopDetail.category} · Reliability{" "}
                <span className="font-bold text-[#18132B] tabular-nums">
                  {shopDetail.reliability_score.toFixed(1)}/100
                </span>
              </p>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <Link
              href="/analytics"
              className="lp-btn inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-white text-[13px] font-bold text-[#18132B] hover:bg-[#FFCC29]"
            >
              <BarChart3 className="w-4 h-4" strokeWidth={2.1} />
              Analytics
            </Link>
            <button
              type="button"
              onClick={() => setShowAddModal(true)}
              className="lp-btn inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-white text-[13px] font-bold text-[#18132B] hover:bg-[#FFCC29]"
            >
              <Plus className="w-4 h-4" strokeWidth={2.3} />
              Add Item
            </button>
            <button
              type="button"
              disabled={confirmAllMutation.isPending}
              onClick={() => confirmAllMutation.mutate()}
              className="lp-btn inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-[#10B981] text-[#18132B] text-[13px] font-bold hover:bg-[#18132B] hover:text-white disabled:opacity-50"
            >
              <Check className="w-4 h-4" strokeWidth={2.5} />
              {confirmAllMutation.isPending ? "Confirming..." : "Confirm All"}
            </button>
          </div>
        </div>

        {detailError && (
          <div className="mb-5 lp-panel rounded-xl p-4 bg-[#FEE2E2] text-[13px] font-bold text-[#B91C1C]">
            {(detailErrObj as Error).message}
          </div>
        )}

        {/* Shop WhatsApp / Mobile Number */}
        <section className="lp-panel rounded-xl p-4 sm:p-5 mb-5">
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
                className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]"
              >
                <Phone className="w-3.5 h-3.5 text-[#10B981]" strokeWidth={2.2} />
                <span>Shop WhatsApp / Mobile Number</span>
                {shopDetail && !isValidIndianPhone(shopDetail.whatsapp_number) && (
                  <span className="px-2 py-0.5 rounded bg-[#FEF3C7] border border-[#18132B]/40 text-[10px] font-bold text-[#92400E]">
                    Not set
                  </span>
                )}
              </label>
              <div className="mt-1.5 flex items-center gap-2">
                <span className="h-10 px-3 rounded-lg bg-[#FFF8EB] border-[1.5px] border-[#18132B] inline-flex items-center text-[13px] font-bold text-[#18132B] tabular-nums shrink-0">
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
              className="lp-btn h-10 px-4 rounded-lg bg-[#18132B] text-white text-[13px] font-bold hover:bg-[#10B981] hover:text-[#18132B] disabled:opacity-40 whitespace-nowrap"
            >
              {savePhoneMutation.isPending ? "Saving..." : "Save Number"}
            </button>
          </form>
        </section>

        {/* Top Bar: Quick Text Stock Update */}
        <section className="lp-panel rounded-xl overflow-hidden mb-6">
          <div className="px-5 py-3 bg-[#FFF8EB] border-b-[1.5px] border-[#18132B] flex items-center justify-between gap-2 flex-wrap">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#10B981]" strokeWidth={2.2} />
              <span className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#18132B]">
                Quick Text Stock Update
              </span>
            </div>
            <span className="text-[11px] font-semibold text-[#18132B]/60">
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
                  className={`absolute right-1.5 p-1.5 rounded-md border-[1.5px] border-[#18132B] transition-all ${
                    isListening
                      ? "bg-[#FF5A36] text-white animate-pulse"
                      : "bg-[#FFF8EB] text-[#18132B] hover:bg-[#FFCC29]"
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
                className="lp-btn h-10 px-4 rounded-lg bg-[#2B50EC] text-white text-[13px] font-bold hover:bg-[#18132B] inline-flex items-center justify-center gap-1.5 disabled:opacity-40 whitespace-nowrap"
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
                      className="lp-btn h-10 px-4 rounded-lg bg-[#10B981] text-[#18132B] text-[13px] font-bold hover:bg-[#18132B] hover:text-white inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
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
                    className="h-10 px-4 rounded-lg border-[1.5px] border-[#18132B]/25 bg-[#E5E7EB] text-[#18132B]/45 text-[13px] font-bold inline-flex items-center justify-center gap-1.5 cursor-not-allowed whitespace-nowrap"
                  >
                    <span>Send via WhatsApp</span>
                  </button>
                );
              })()}
            </form>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-bold uppercase tracking-[0.05em] text-[#18132B]/55 mr-1">
                Examples:
              </span>
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  type="button"
                  onClick={() => setWaMessage(chip)}
                  className="px-2.5 py-1 rounded-md border border-[#18132B]/35 bg-[#FFF8EB] text-[11px] font-semibold text-[#18132B] hover:border-[#18132B] hover:bg-[#FFCC29]/50"
                >
                  {chip}
                </button>
              ))}
            </div>

            {lastWebhookReply && (
              <div className="p-3 rounded-lg bg-[#D1FAE5] border-[1.5px] border-[#18132B] text-[12px] font-semibold text-[#18132B] flex flex-wrap items-center justify-between gap-2">
                <span>
                  <strong className="font-bold mr-1">Bot:</strong>
                  {lastWebhookReply.bot_reply}
                </span>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-white border border-[#18132B]/40 text-[#18132B]/75">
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
            <p className="font-display text-[26px] font-extrabold text-[#18132B] tabular-nums mt-0.5">
              {counts.inStock}
            </p>
          </div>
          <div className="lp-panel rounded-xl p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#92400E]">
              Low Stock
            </p>
            <p className="font-display text-[26px] font-extrabold text-[#18132B] tabular-nums mt-0.5">
              {counts.lowStock}
            </p>
          </div>
          <div className="lp-panel rounded-xl p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#B91C1C]">
              Out of Stock
            </p>
            <p className="font-display text-[26px] font-extrabold text-[#18132B] tabular-nums mt-0.5">
              {counts.outOfStock}
            </p>
          </div>
          <div className="lp-panel rounded-xl p-4">
            <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/60">
              Unconfirmed
            </p>
            <p className="font-display text-[26px] font-extrabold text-[#18132B] tabular-nums mt-0.5">
              {counts.unconfirmed}
            </p>
          </div>
        </div>

        {/* Inventory Rows */}
        <section className="lp-panel rounded-xl overflow-hidden">
          <div className="px-5 py-3 bg-[#FFF8EB] border-b-[1.5px] border-[#18132B] flex items-center justify-between">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#18132B]">
              Catalog Inventory ({products.length} items)
            </h2>
            <span className="text-[11px] font-semibold text-[#18132B]/55">
              One-tap status updates
            </span>
          </div>

          <div className="divide-y divide-[#18132B]/15">
            {detailLoading ? (
              <div className="p-8 text-[13px] font-semibold text-[#18132B]/60">
                Loading live inventory...
              </div>
            ) : products.length === 0 ? (
              <div className="p-8 text-[13px] font-semibold text-[#18132B]/60">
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
          <div className="px-5 py-3 bg-[#FFF8EB] border-b-[1.5px] border-[#18132B]">
            <h2 className="text-[12px] font-bold uppercase tracking-[0.06em] text-[#18132B]">
              Recent WhatsApp Update Log
            </h2>
          </div>
          {logsLoading ? (
            <div className="p-5 text-[12px] text-[#18132B]/60">Loading logs...</div>
          ) : waLogs.length === 0 ? (
            <div className="p-5 text-[12px] text-[#18132B]/60">
              No WhatsApp updates recorded for this shop yet.
            </div>
          ) : (
            <div className="divide-y divide-[#18132B]/10">
              {waLogs.map((log) => (
                <div
                  key={log.id}
                  className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12px]"
                >
                  <div className="min-w-0">
                    <span className="font-bold text-[#18132B]">
                      &ldquo;{log.raw_message}&rdquo;
                    </span>
                    <span className="text-[#18132B]/65 ml-2">
                      &rarr; {log.bot_reply}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 tabular-nums">
                    {log.parser_source && (
                      <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-[#FFF8EB] border border-[#18132B]/30 text-[#18132B]/70">
                        {log.parser_source}
                      </span>
                    )}
                    {log.parsed_status && (
                      <StockIndicator status={log.parsed_status} compact />
                    )}
                    <span className="text-[11px] text-[#18132B]/55">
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
        <div className="fixed bottom-6 right-6 z-50 bg-[#18132B] text-white border-[1.5px] border-[#18132B] shadow-[3px_3px_0px_#FFCC29] px-4 py-2.5 rounded-lg text-[13px] font-bold">
          {toast}
        </div>
      )}

      {/* Add Product Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-[#18132B]/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="lp-panel rounded-2xl bg-white w-full max-w-md p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#2B50EC]">
                  Catalog Addition
                </p>
                <h2 className="font-display text-[20px] font-extrabold text-[#18132B] mt-0.5">
                  Add Product or Offer
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="p-1 rounded-lg border-[1.5px] border-[#18132B] hover:bg-[#FFCC29]"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" strokeWidth={2.2} />
              </button>
            </div>

            <form onSubmit={handleCreateProduct} className="mt-5 space-y-3.5">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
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
                  <label className="block text-[11px] font-bold uppercase tracking-[0.06em] text-[#18132B]/70">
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

              <label className="flex items-center gap-2 p-3 rounded-lg bg-[#FFF8EB] border-[1.5px] border-[#18132B] cursor-pointer">
                <input
                  type="checkbox"
                  checked={newIsFestival}
                  onChange={(e) => setNewIsFestival(e.target.checked)}
                  className="accent-[#FFCC29]"
                />
                <span className="text-[13px] font-bold text-[#18132B]">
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
                className="lp-btn w-full py-2.5 rounded-lg bg-[#18132B] text-white text-[13px] font-bold hover:bg-[#10B981] hover:text-[#18132B] disabled:opacity-50"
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
