from datetime import datetime, timezone
from app.models import Product


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def compute_effective_status(product: Product, now: datetime | None = None) -> str:
    """
    Dynamically compute effective stock status.
    If (now - last_updated_at) > ttl_hours, effective_status becomes UNCONFIRMED.
    """
    now_utc = ensure_utc(now or datetime.now(timezone.utc))
    updated_utc = ensure_utc(product.last_updated_at)
    elapsed_hours = (now_utc - updated_utc).total_seconds() / 3600.0
    if elapsed_hours > float(product.ttl_hours):
        return "UNCONFIRMED"
    return product.stock_status


def compute_minutes_since_update(product: Product, now: datetime | None = None) -> int:
    now_utc = ensure_utc(now or datetime.now(timezone.utc))
    updated_utc = ensure_utc(product.last_updated_at)
    return max(0, int((now_utc - updated_utc).total_seconds() // 60))
