export type UserRole = "customer" | "vendor" | "admin";
export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK" | "UNCONFIRMED";
export type ReportStatus = "PENDING" | "VERIFIED" | "DISMISSED";

export interface User {
  id: string;
  name: string;
  email?: string | null;
  phone?: string | null;
  avatar_url?: string | null;
  role: UserRole;
  shop_id?: string | null;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export interface PublicStats {
  total_shops: number;
  verified_shops: number;
  total_products: number;
  total_searches: number;
}

export interface PhotoUploadResponse {
  url: string;
  storage: string;
  filename: string;
}

export interface Product {
  id: string;
  shop_id: string;
  name: string;
  normalized_name: string;
  category: string;
  brand?: string | null;
  quantity?: number | null;
  image_url?: string | null;
  mrp: number;
  offer_price: number | null;
  is_festival_special: boolean;
  stock_status: StockStatus;
  effective_status: StockStatus;
  ttl_hours: number;
  last_updated_at: string;
  minutes_since_update: number;
  match_score?: number | null;
}

export interface ShopSummary {
  id: string;
  vendor_id?: string | null;
  name: string;
  owner_name: string;
  category: string;
  address: string;
  whatsapp_number: string;
  latitude: number;
  longitude: number;
  open_hours: string;
  reliability_score: number;
  profile_views: number;
  is_verified: boolean;
  is_active?: boolean;
  is_suspended?: boolean;
  photo_url?: string | null;
  photo_urls?: string[];
  distance_km: number | null;
  primary_status: StockStatus;
  matched_products: Product[];
  products_count: number;
  offers_count: number;
}

export interface ShopDetail {
  id: string;
  vendor_id?: string | null;
  name: string;
  owner_name: string;
  category: string;
  address: string;
  whatsapp_number: string;
  latitude: number;
  longitude: number;
  open_hours: string;
  reliability_score: number;
  profile_views: number;
  is_verified: boolean;
  is_active?: boolean;
  is_suspended?: boolean;
  photo_url?: string | null;
  photo_urls?: string[];
  created_at: string;
  products: Product[];
}

export interface ConfirmAllResponse {
  shop_id: string;
  confirmed_count: number;
  reliability_score: number;
  confirmed_at: datetime_str;
}

type datetime_str = string;

export interface CreateProductPayload {
  name: string;
  category: string;
  brand?: string | null;
  quantity?: number | null;
  image_url?: string | null;
  mrp: number;
  offer_price?: number | null;
  is_festival_special: boolean;
  stock_status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK";
  ttl_hours: number;
}

export interface ReservationPayload {
  product_id: string;
  shop_id: string;
  customer_name?: string;
  quantity: number;
}

export interface ReservationResponse {
  reference_code: string;
  expires_in_minutes: number;
  expires_at: string;
  whatsapp_url?: string | null;
}

export interface StockReportPayload {
  product_id: string;
  reported_status: StockStatus;
  reporter_lat: number;
  reporter_lng: number;
  bypass_gps: boolean;
}

export interface StockReport {
  id: string;
  product_id: string;
  product_name?: string | null;
  shop_id: string;
  shop_name?: string | null;
  reported_status: StockStatus;
  distance_meters: number;
  status: ReportStatus;
  created_at: string;
  new_reliability_score?: number | null;
}

export interface LocalSearchTerm {
  term: string;
  count: number;
  prev_count: number;
  trend_pct: number;
  is_seed_data?: boolean;
}

export interface UnmetDemandCluster {
  cluster_id: int_num;
  cluster_label: string;
  search_count: number;
  sample_queries: string[];
  is_seed_data?: boolean;
  clustering_method?: string;
}

type int_num = number;

export interface StockOutImpactItem {
  product_id: string;
  product_name: string;
  effective_status: StockStatus;
  estimated_missed_searches: number;
  minutes_since_update: number;
}

export interface VendorAnalytics {
  shop_id: string;
  shop_name: string;
  shop_lat?: number;
  shop_lng?: number;
  radius_km?: number;
  profile_views: number;
  reliability_score: number;
  reliability_explanation?: string | null;
  missed_demand_count: number;
  total_searches_30d: number;
  has_seed_data: boolean;
  ai_source?: string;
  action_hint?: string | null;
  top_local_searches: LocalSearchTerm[];
  unmet_demand_clusters: UnmetDemandCluster[];
  stock_out_impact: StockOutImpactItem[];
}

export interface AdminOverview {
  shops: ShopSummary[];
  reports: StockReport[];
  stats: {
    total_shops: number;
    verified_shops: number;
    pending_reports: number;
    total_products: number;
  };
}

export interface WhatsappWebhookPayload {
  shop_id: string;
  sender_phone?: string;
  message: string;
}

export interface WhatsappWebhookResponse {
  matched: boolean;
  shop_id: string;
  shop_name: string;
  matched_product_id?: string | null;
  matched_product_name?: string | null;
  parsed_product_text?: string | null;
  parsed_brand?: string | null;
  parsed_quantity?: number | null;
  parsed_status?: StockStatus | null;
  ai_source?: string;
  parser_source?: string;
  bot_reply: string;
  product?: Product | null;
}

export interface WhatsappLog {
  id: string;
  shop_id: string;
  sender_phone?: string | null;
  raw_message: string;
  matched_product_id?: string | null;
  matched_product_name?: string | null;
  parsed_quantity?: number | null;
  parsed_status?: StockStatus | null;
  parser_source?: string | null;
  bot_reply: string;
  created_at: string;
}

export interface DbHealth {
  engine: string;
  postgis: boolean;
  postgis_version?: string | null;
  table_counts: Record<string, number>;
}

export interface ShopRegisterPayload {
  name: string;
  owner_name: string;
  category: string;
  address: string;
  phone: string;
  whatsapp_number?: string;
  open_hours: string;
  latitude: number;
  longitude: number;
  photo_urls?: string[];
}

export interface ShopRegisterResponse {
  access_token: string;
  token_type: string;
  user: User;
  shop: ShopDetail;
}
