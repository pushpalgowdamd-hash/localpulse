import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Enum as SAEnum,
    Float,
    ForeignKey,
    Integer,
    Numeric,
    String,
    Text,
)
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def gen_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    name = Column(String(120), nullable=False)
    email = Column(String(255), unique=True, nullable=True)
    phone = Column(String(20), unique=True, nullable=True)
    avatar_url = Column(Text, nullable=True)
    supabase_uid = Column(String(128), unique=True, nullable=True)
    role = Column(
        SAEnum("customer", "vendor", "admin", name="user_role"),
        nullable=False,
        default="customer",
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    shops = relationship("Shop", back_populates="vendor", cascade="all, delete-orphan")


class Shop(Base):
    __tablename__ = "shops"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    vendor_id = Column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="CASCADE"), nullable=True)
    name = Column(String(150), unique=True, nullable=False)
    owner_name = Column(String(120), nullable=False)
    category = Column(String(60), nullable=False)
    address = Column(Text, nullable=False)
    whatsapp_number = Column(String(20), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    open_hours = Column(String(60), default="07:00 AM - 09:30 PM")
    reliability_score = Column(Float, nullable=False, default=85.0)
    profile_views = Column(Integer, nullable=False, default=0)
    is_verified = Column(Boolean, nullable=False, default=True)
    is_active = Column(Boolean, nullable=False, default=True)
    is_suspended = Column(Boolean, nullable=False, default=False)
    photo_url = Column(Text, nullable=True)
    photo_urls = Column(JSONB, nullable=True, default=list)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    vendor = relationship("User", back_populates="shops")
    products = relationship("Product", back_populates="shop", cascade="all, delete-orphan")
    reports = relationship("StockReport", back_populates="shop", cascade="all, delete-orphan")
    reservations = relationship("Reservation", back_populates="shop", cascade="all, delete-orphan")
    whatsapp_logs = relationship("WhatsappUpdateLog", back_populates="shop", cascade="all, delete-orphan")


class Product(Base):
    __tablename__ = "products"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    shop_id = Column(UUID(as_uuid=False), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(150), nullable=False)
    normalized_name = Column(String(150), nullable=False, index=True)
    category = Column(String(60), nullable=False)
    brand = Column(String(100), nullable=True)
    quantity = Column(Integer, nullable=True)
    mrp = Column(Numeric(10, 2), nullable=False)
    offer_price = Column(Numeric(10, 2), nullable=True)
    is_festival_special = Column(Boolean, nullable=False, default=False)
    stock_status = Column(
        SAEnum("IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "UNCONFIRMED", name="stock_status_enum"),
        nullable=False,
        default="IN_STOCK",
    )
    ttl_hours = Column(Integer, nullable=False, default=24)
    last_updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    shop = relationship("Shop", back_populates="products")
    reports = relationship("StockReport", back_populates="product", cascade="all, delete-orphan")
    reservations = relationship("Reservation", back_populates="product", cascade="all, delete-orphan")


class SearchLog(Base):
    __tablename__ = "search_logs"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    query_raw = Column(String(200), nullable=False)
    query_normalized = Column(String(200), nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    results_count = Column(Integer, nullable=False, default=0)
    is_seed_data = Column(Boolean, nullable=False, default=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)


class StockReport(Base):
    __tablename__ = "stock_reports"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    product_id = Column(UUID(as_uuid=False), ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    shop_id = Column(UUID(as_uuid=False), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    user_id = Column(UUID(as_uuid=False), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    reported_status = Column(
        SAEnum("IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "UNCONFIRMED", name="stock_status_enum"),
        nullable=False,
    )
    reporter_lat = Column(Float, nullable=False)
    reporter_lng = Column(Float, nullable=False)
    distance_meters = Column(Float, nullable=False)
    status = Column(
        SAEnum("PENDING", "VERIFIED", "DISMISSED", name="report_status_enum"),
        nullable=False,
        default="PENDING",
    )
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    product = relationship("Product", back_populates="reports")
    shop = relationship("Shop", back_populates="reports")


class Reservation(Base):
    __tablename__ = "reservations"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    reference_code = Column(String(20), unique=True, nullable=False)
    product_id = Column(UUID(as_uuid=False), ForeignKey("products.id", ondelete="CASCADE"), nullable=False)
    shop_id = Column(UUID(as_uuid=False), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    customer_name = Column(String(100), nullable=True)
    quantity = Column(Integer, nullable=False, default=1)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    product = relationship("Product", back_populates="reservations")
    shop = relationship("Shop", back_populates="reservations")


class WhatsappUpdateLog(Base):
    __tablename__ = "whatsapp_update_logs"

    id = Column(UUID(as_uuid=False), primary_key=True, default=gen_uuid)
    shop_id = Column(UUID(as_uuid=False), ForeignKey("shops.id", ondelete="CASCADE"), nullable=False)
    sender_phone = Column(String(30), nullable=True)
    raw_message = Column(Text, nullable=False)
    matched_product_id = Column(UUID(as_uuid=False), ForeignKey("products.id", ondelete="SET NULL"), nullable=True)
    parsed_quantity = Column(Integer, nullable=True)
    parsed_status = Column(
        SAEnum("IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK", "UNCONFIRMED", name="stock_status_enum"),
        nullable=True,
    )
    parser_source = Column(String(40), nullable=True)
    bot_reply = Column(Text, nullable=False)
    created_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)

    shop = relationship("Shop", back_populates="whatsapp_logs")
    matched_product = relationship("Product")


class VendorAiCache(Base):
    __tablename__ = "vendor_ai_cache"

    shop_id = Column(UUID(as_uuid=False), ForeignKey("shops.id", ondelete="CASCADE"), primary_key=True)
    cache_type = Column(String(32), primary_key=True)  # "reliability" | "analytics"
    fingerprint = Column(String(64), nullable=False)
    payload = Column(JSONB, nullable=False)
    ai_source = Column(String(64), nullable=False, default="gemini-3.5-flash-lite")
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utcnow)
