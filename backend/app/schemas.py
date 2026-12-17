from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field

UserRole = Literal["customer", "vendor", "admin"]
StockStatus = Literal["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "UNCONFIRMED"]
ReportStatus = Literal["PENDING", "VERIFIED", "DISMISSED"]


class LoginRequest(BaseModel):
    phone: str = Field(..., min_length=6, max_length=20)
    otp: str = Field(..., min_length=4, max_length=8)
    role: Optional[UserRole] = None
    name: Optional[str] = None


class UserOut(BaseModel):
    id: str
    name: str
    phone: str
    role: UserRole
    shop_id: Optional[str] = None

    model_config = {"from_attributes": True}


class LoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class ProductOut(BaseModel):
    id: str
    shop_id: str
    name: str
    normalized_name: str
    category: str
    mrp: float
    offer_price: Optional[float] = None
    is_festival_special: bool = False
    stock_status: StockStatus
    effective_status: StockStatus
    ttl_hours: int
    last_updated_at: datetime
    minutes_since_update: int
    match_score: Optional[float] = None

    model_config = {"from_attributes": True}


class ProductStatusUpdate(BaseModel):
    stock_status: Literal["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"]


class ProductCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=150)
    category: str = Field(..., min_length=1, max_length=60)
    mrp: float = Field(..., gt=0)
    offer_price: Optional[float] = Field(default=None, gt=0)
    is_festival_special: bool = False
    stock_status: Literal["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"] = "IN_STOCK"
    ttl_hours: int = Field(default=24, ge=1, le=720)


class ShopSummaryOut(BaseModel):
    id: str
    vendor_id: Optional[str] = None
    name: str
    owner_name: str
    category: str
    address: str
    whatsapp_number: str
    latitude: float
    longitude: float
    open_hours: str
    reliability_score: float
    profile_views: int
    is_verified: bool
    distance_km: Optional[float] = None
    primary_status: StockStatus
    matched_products: list[ProductOut] = []
    products_count: int = 0
    offers_count: int = 0

    model_config = {"from_attributes": True}


class ShopDetailOut(BaseModel):
    id: str
    vendor_id: Optional[str] = None
    name: str
    owner_name: str
    category: str
    address: str
    whatsapp_number: str
    latitude: float
    longitude: float
    open_hours: str
    reliability_score: float
    profile_views: int
    is_verified: bool
    created_at: datetime
    products: list[ProductOut] = []

    model_config = {"from_attributes": True}


class ConfirmAllResponse(BaseModel):
    shop_id: str
    confirmed_count: int
    reliability_score: float
    confirmed_at: datetime


class ReservationRequest(BaseModel):
    product_id: str
    shop_id: str
    customer_name: Optional[str] = "Customer"
    quantity: int = Field(default=1, ge=1, le=50)


class ReservationResponse(BaseModel):
    reference_code: str
    expires_in_minutes: int
    expires_at: datetime
    whatsapp_url: str


class StockReportRequest(BaseModel):
    product_id: str
    reported_status: StockStatus
    reporter_lat: float
    reporter_lng: float
    bypass_gps: bool = False


class StockReportOut(BaseModel):
    id: str
    product_id: str
    product_name: Optional[str] = None
    shop_id: str
    shop_name: Optional[str] = None
    reported_status: StockStatus
    distance_meters: float
    status: ReportStatus
    created_at: datetime
    new_reliability_score: Optional[float] = None

    model_config = {"from_attributes": True}


class LocalSearchTerm(BaseModel):
    term: str
    count: int
    prev_count: int
    trend_pct: float
    is_seed_data: bool = False


class UnmetDemandCluster(BaseModel):
    cluster_id: int
    cluster_label: str
    search_count: int
    sample_queries: list[str]
    is_seed_data: bool = False


class StockOutImpactItem(BaseModel):
    product_id: str
    product_name: str
    effective_status: StockStatus
    estimated_missed_searches: int
    minutes_since_update: int


class VendorAnalyticsResponse(BaseModel):
    shop_id: str
    shop_name: str
    profile_views: int
    reliability_score: float
    missed_demand_count: int
    total_searches_30d: int = 0
    has_seed_data: bool = False
    top_local_searches: list[LocalSearchTerm]
    unmet_demand_clusters: list[UnmetDemandCluster]
    stock_out_impact: list[StockOutImpactItem]


class ReportResolveRequest(BaseModel):
    status: Literal["VERIFIED", "DISMISSED"]


class ShopVerifyRequest(BaseModel):
    is_verified: Optional[bool] = None


class AdminOverviewResponse(BaseModel):
    shops: list[ShopSummaryOut]
    reports: list[StockReportOut]
    stats: dict


class WhatsappWebhookRequest(BaseModel):
    shop_id: str
    sender_phone: Optional[str] = None
    message: str = Field(..., min_length=1, max_length=500)


class WhatsappWebhookResponse(BaseModel):
    matched: bool
    shop_id: str
    shop_name: str
    matched_product_id: Optional[str] = None
    matched_product_name: Optional[str] = None
    parsed_quantity: Optional[int] = None
    parsed_status: Optional[StockStatus] = None
    bot_reply: str
    product: Optional[ProductOut] = None


class WhatsappLogOut(BaseModel):
    id: str
    shop_id: str
    sender_phone: Optional[str] = None
    raw_message: str
    matched_product_id: Optional[str] = None
    matched_product_name: Optional[str] = None
    parsed_quantity: Optional[int] = None
    parsed_status: Optional[StockStatus] = None
    bot_reply: str
    created_at: datetime


class DbHealthResponse(BaseModel):
    engine: str
    postgis: bool
    postgis_version: Optional[str] = None
    table_counts: dict[str, int]
