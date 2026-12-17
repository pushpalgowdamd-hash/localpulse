import { getStoredToken } from "./auth";
import type {
  AdminOverview,
  ConfirmAllResponse,
  CreateProductPayload,
  DbHealth,
  LoginResponse,
  Product,
  ReportStatus,
  ReservationPayload,
  ReservationResponse,
  ShopDetail,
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
const envUrl = (process.env.NEXT_PUBLIC_API_URL || "").trim();
const isValidHttpUrl =
  envUrl.startsWith("http://") || envUrl.startsWith("https://");

const RAW_API_BASE = (
  process.env.NODE_ENV === "development"
    ? isValidHttpUrl
      ? envUrl
      : "http://localhost:8000/api/v1"
    : envUrl.includes("onrender.com") && isValidHttpUrl
    ? envUrl
    : RENDER_API_URL
).replace(/\/+$/, "");

const API_BASE = RAW_API_BASE.endsWith("/api/v1")
  ? RAW_API_BASE
  : `${RAW_API_BASE}/api/v1`;

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const token = getStoredToken();
  const authHeaders: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {};

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      ...authHeaders,
      ...(options?.headers || {}),
    },
    cache: "no-store",
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status}) [${API_BASE}${path}]`;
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

export const api = {
  getDbHealth() {
    return request<DbHealth>("/health/db");
  },

  login(phone: string, otp: string) {
    return request<LoginResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phone, otp }),
    });
  },

  getMe() {
    return request<User>("/auth/me");
  },

  getNearbyShops(params: {
    lat?: number;
    lng?: number;
    radius_km?: number;
    q?: string;
    category?: string;
    offers_only?: boolean;
  }) {
    const sp = new URLSearchParams();
    sp.set("lat", String(params.lat ?? 13.2793));
    sp.set("lng", String(params.lng ?? 77.6257));
    sp.set("radius_km", String(params.radius_km ?? 5));
    if (params.q) sp.set("q", params.q);
    if (params.category && params.category !== "All") sp.set("category", params.category);
    if (params.offers_only) sp.set("offers_only", "true");
    return request<ShopSummary[]>(`/shops/nearby?${sp.toString()}`);
  },

  getShopDetail(shopId: string) {
    return request<ShopDetail>(`/shops/${shopId}`);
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
    return request<{ id: string; name: string; is_verified: boolean }>(
      `/admin/shops/${shopId}/verify`,
      {
        method: "PATCH",
        body: isVerified !== undefined ? JSON.stringify({ is_verified: isVerified }) : undefined,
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
