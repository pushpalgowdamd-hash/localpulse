import { getStoredToken } from "./auth";
import type {
  AdminOverview,
  ConfirmAllResponse,
  CreateProductPayload,
  DbHealth,
  LoginResponse,
  PhotoUploadResponse,
  Product,
  PublicStats,
  ReportStatus,
  ReservationPayload,
  ReservationResponse,
  ShopDetail,
  ShopRegisterPayload,
  ShopRegisterResponse,
  ShopSummary,
  StockReport,
  StockReportPayload,
  User,
  VendorAnalytics,
  WhatsappLog,
  WhatsappWebhookPayload,
  WhatsappWebhookResponse,
} from "./types";

const RENDER_API_URL = "https://localpulse-i5ui.onrender.com/api/v1";
const LOCAL_API_URL = "http://localhost:8000/api/v1";
const envUrl = (process.env.NEXT_PUBLIC_API_URL || "").trim();
const isValidHttpUrl =
  envUrl.startsWith("http://") || envUrl.startsWith("https://");

function resolveApiBase(): string {
  // Always keep Vercel / non-localhost production builds pinned to Render.
  if (typeof window !== "undefined") {
    const host = window.location.hostname;
    const isLocalHost = host === "localhost" || host === "127.0.0.1";
    if (isLocalHost) {
      const base = isValidHttpUrl && !envUrl.includes("onrender.com")
        ? envUrl
        : LOCAL_API_URL;
      const clean = base.replace(/\/+$/, "");
      return clean.endsWith("/api/v1") ? clean : `${clean}/api/v1`;
    }
  }

  const base =
    process.env.NODE_ENV === "development"
      ? isValidHttpUrl
        ? envUrl
        : LOCAL_API_URL
      : envUrl.includes("onrender.com") && isValidHttpUrl
      ? envUrl
      : RENDER_API_URL;
  const clean = base.replace(/\/+$/, "");
  return clean.endsWith("/api/v1") ? clean : `${clean}/api/v1`;
}

const getApiBase = () => resolveApiBase();

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const apiBase = getApiBase();
  const token = getStoredToken();
  const authHeaders: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {};

  const res = await fetch(`${apiBase}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status}) [${apiBase}${path}]`;
    try {
      const data = await res.json();
      if (data?.detail) {
        detail = typeof data.detail === "string" ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore json parse errors
    }
    throw new Error(detail);
  }

  return res.json() as Promise<T>;
}

export function formatMinutesAgo(minutes: number): string {
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  return `${days}d ago`;
}

export function formatINR(value: number): string {
  return `₹${Number.isInteger(value) ? value : value.toFixed(2)}`;
}

export function formatDistance(km: number | null | undefined): string {
  if (km === null || km === undefined || Number.isNaN(km)) return "Nearby";
  if (km < 1) {
    const meters = Math.max(10, Math.round(km * 1000));
    return `${meters} m away`;
  }
  return `${km.toFixed(1)} km away`;
}

export function normalizeIndianMobile(raw: string | null | undefined): string | null {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) {
    digits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) return null;
  if (/^980000000\d$/.test(digits)) return null;
  return `91${digits}`;
}

export function isValidIndianPhone(raw: string | null | undefined): boolean {
  return normalizeIndianMobile(raw) !== null;
}

export function formatDisplayPhone(raw: string | null | undefined): string {
  const norm = normalizeIndianMobile(raw);
  if (!norm) return "";
  return `+91 ${norm.slice(2, 7)} ${norm.slice(7)}`;
}

export const api = {
  getDbHealth() {
    return request<DbHealth>("/health/db");
  },

  exchangeSupabaseToken(payload: {
    access_token: string;
    requested_role?: "customer" | "vendor";
    name?: string;
  }) {
    return request<LoginResponse>("/auth/supabase-exchange", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getPublicStats() {
    return request<PublicStats>("/auth/public-stats");
  },

  async uploadShopPhoto(file: File): Promise<PhotoUploadResponse> {
    const apiBase = getApiBase();
    const token = getStoredToken();
    const formData = new FormData();
    formData.append("file", file);
    const res = await fetch(`${apiBase}/uploads/shop-photo`, {
      method: "POST",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      let detail = `Upload failed (${res.status})`;
      try {
        const data = await res.json();
        if (data?.detail) detail = String(data.detail);
      } catch {
        // ignore
      }
      throw new Error(detail);
    }
    return res.json() as Promise<PhotoUploadResponse>;
  },

  getMe() {
    return request<User>("/auth/me");
  },

  getNearbyShops(params: {
    lat?: number;
    lng?: number;
    radius_km?: number;
    auto_expand?: boolean;
    q?: string;
    category?: string;
    offers_only?: boolean;
  }) {
    const sp = new URLSearchParams();
    sp.set("lat", String(params.lat ?? 13.2793));
    sp.set("lng", String(params.lng ?? 77.6257));
    sp.set("radius_km", String(params.radius_km ?? 5));
    sp.set("auto_expand", String(params.auto_expand ?? true));
    if (params.q) sp.set("q", params.q);
    if (params.category && params.category !== "All") sp.set("category", params.category);
    if (params.offers_only) sp.set("offers_only", "true");
    return request<ShopSummary[]>(`/shops/nearby?${sp.toString()}`);
  },

  async getNearbyShopsWithMeta(
    params: {
      lat: number;
      lng: number;
      radius_km?: number;
      auto_expand?: boolean;
      q?: string;
      category?: string;
      offers_only?: boolean;
    },
    signal?: AbortSignal
  ): Promise<{
    shops: ShopSummary[];
    matchedRadiusKm: string | null;
    canonicalQuery: string | null;
    searchSource: string | null;
  }> {
    const sp = new URLSearchParams();
    sp.set("lat", String(params.lat));
    sp.set("lng", String(params.lng));
    sp.set("radius_km", String(params.radius_km ?? 1));
    sp.set("auto_expand", String(params.auto_expand ?? true));
    if (params.q) sp.set("q", params.q);
    if (params.category && params.category !== "All") sp.set("category", params.category);
    if (params.offers_only) sp.set("offers_only", "true");

    const apiBase = getApiBase();
    const token = getStoredToken();
    const res = await fetch(`${apiBase}/shops/nearby?${sp.toString()}`, {
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      cache: "no-store",
      signal,
    });
    if (!res.ok) {
      let detail = `Request failed (${res.status}) [${apiBase}/shops/nearby]`;
      try {
        const data = await res.json();
        if (data?.detail) detail = `${String(data.detail)} (HTTP ${res.status})`;
      } catch {
        // ignore
      }
      console.error("[LocalPulse] GET /shops/nearby error:", res.status, detail);
      throw new Error(detail);
    }
    const matchedRadiusKm = res.headers.get("X-Matched-Radius-Km");
    const canonicalQuery = res.headers.get("X-Canonical-Query");
    const searchSource = res.headers.get("X-Search-Source");
    const shops = (await res.json()) as ShopSummary[];
    return { shops, matchedRadiusKm, canonicalQuery, searchSource };
  },

  registerShop(payload: ShopRegisterPayload) {
    return request<ShopRegisterResponse>("/shops/register", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getShopDetail(shopId: string) {
    return request<ShopDetail>(`/shops/${shopId}`);
  },

  async transcribeVoice(
    audioBlob: Blob,
    filename = "voice.webm"
  ): Promise<{
    transcript: string;
    canonical_query: string;
    detected_language: string;
    ai_source: string;
  }> {
    const form = new FormData();
    form.append("file", audioBlob, filename);
    const res = await fetch(`${resolveApiBase()}/search/voice`, {
      method: "POST",
      body: form,
    });
    if (!res.ok) {
      let detail = `Voice transcription failed (${res.status})`;
      try {
        const body = (await res.json()) as { detail?: string };
        if (body?.detail) detail = body.detail;
      } catch {
        // ignore
      }
      throw new Error(detail);
    }
    return res.json();
  },

  updateShopWhatsapp(shopId: string, whatsapp_number: string) {
    return request<ShopDetail>(`/shops/${shopId}`, {
      method: "PATCH",
      body: JSON.stringify({ whatsapp_number }),
    });
  },

  updateProductStatus(
    productId: string,
    stock_status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK"
  ) {
    return request<Product>(`/products/${productId}/status`, {
      method: "PATCH",
      body: JSON.stringify({ stock_status }),
    });
  },

  confirmAllStock(shopId: string) {
    return request<ConfirmAllResponse>(`/shops/${shopId}/confirm-all`, {
      method: "POST",
    });
  },

  createProduct(shopId: string, payload: CreateProductPayload) {
    return request<Product>(`/shops/${shopId}/products`, {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  createWhatsappReservation(payload: ReservationPayload) {
    return request<ReservationResponse>("/reservations/whatsapp-link", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  submitStockReport(payload: StockReportPayload) {
    return request<StockReport>("/reports/stock", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getVendorAnalytics(shopId: string, radiusKm = 3) {
    return request<VendorAnalytics>(`/vendor/${shopId}/analytics?radius_km=${radiusKm}`);
  },

  getAdminOverview() {
    return request<AdminOverview>("/admin/overview");
  },

  toggleShopVerify(shopId: string, isVerified?: boolean) {
    return request<{
      id: string;
      name: string;
      is_verified: boolean;
      is_active?: boolean;
      is_suspended?: boolean;
    }>(`/admin/shops/${shopId}/verify`, {
      method: "PATCH",
      body: isVerified !== undefined ? JSON.stringify({ is_verified: isVerified }) : undefined,
    });
  },

  suspendShop(shopId: string) {
    return request<{
      id: string;
      name: string;
      is_verified: boolean;
      is_active: boolean;
      is_suspended: boolean;
    }>(`/admin/shops/${shopId}/suspend`, {
      method: "POST",
    });
  },

  adminUpdateShopWhatsapp(shopId: string, whatsapp_number: string) {
    return request<{ id: string; name: string; whatsapp_number: string }>(
      `/admin/shops/${shopId}/whatsapp`,
      {
        method: "PATCH",
        body: JSON.stringify({ whatsapp_number }),
      }
    );
  },

  resolveStockReport(reportId: string, status: Exclude<ReportStatus, "PENDING">) {
    return request<StockReport>(`/admin/reports/${reportId}`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    });
  },

  sendWhatsappWebhook(payload: WhatsappWebhookPayload) {
    return request<WhatsappWebhookResponse>("/whatsapp/webhook", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  },

  getWhatsappLogs(shopId?: string, limit = 15) {
    const sp = new URLSearchParams();
    if (shopId) sp.set("shop_id", shopId);
    sp.set("limit", String(limit));
    return request<WhatsappLog[]>(`/whatsapp/logs?${sp.toString()}`);
  },
};
