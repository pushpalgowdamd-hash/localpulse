import math
from datetime import datetime, timezone
from sqlalchemy.orm import Session

from app.models import Product, Shop, StockReport
from app.services.ttl_service import ensure_utc


def compute_shop_reliability(db: Session, shop_id: str, now: datetime | None = None) -> float:
    """
    Dynamic Vendor Reliability Score (0-100):
    - Bayesian Smoothed Accuracy: A = (10 * 0.85 + accurate) / (10 + accurate + mismatches)
    - Freshness Decay Factor: F = avg(exp(-0.35 * (delta_t / ttl_i))) across active products
    - Final Score = round((0.65 * A + 0.35 * F) * 100, 1)
    """
    now_utc = ensure_utc(now or datetime.now(timezone.utc))
    products = db.query(Product).filter(Product.shop_id == shop_id).all()
    reports = db.query(StockReport).filter(StockReport.shop_id == shop_id).all()

    mismatches = sum(1 for r in reports if r.status in ("PENDING", "VERIFIED"))
    dismissed_count = sum(1 for r in reports if r.status == "DISMISSED")

    fresh_products = 0
    decay_values: list[float] = []

    for prod in products:
        updated_utc = ensure_utc(prod.last_updated_at)
        delta_hours = max(0.0, (now_utc - updated_utc).total_seconds() / 3600.0)
        ttl = max(1.0, float(prod.ttl_hours))
        if delta_hours <= ttl:
            fresh_products += 1
        decay_values.append(math.exp(-0.35 * (delta_hours / ttl)))

    accurate = fresh_products + dismissed_count
    accuracy = (10.0 * 0.85 + accurate) / (10.0 + accurate + mismatches)
    freshness = sum(decay_values) / len(decay_values) if decay_values else 0.85

    score = round((0.65 * accuracy + 0.35 * freshness) * 100.0, 1)
    score = max(0.0, min(100.0, score))

    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if shop:
        shop.reliability_score = score
    return score
