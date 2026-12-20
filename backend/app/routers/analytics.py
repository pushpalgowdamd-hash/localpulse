from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.auth import require_vendor
from app.database import get_db
from app.ml.demand_clustering import cluster_unmet_demand
from app.ml.search_engine import match_products
from app.ml.trends import compute_local_search_trends
from app.models import SearchLog, Shop, User
from app.services.geo_service import haversine_km
from app.services.llm_parser import get_cached_vendor_hint
from app.services.ttl_service import (
    compute_effective_status,
    compute_minutes_since_update,
    ensure_utc,
)
from app.schemas import StockOutImpactItem, VendorAnalyticsResponse

router = APIRouter(prefix="/vendor", tags=["analytics"])


@router.get("/{shop_id}/analytics", response_model=VendorAnalyticsResponse)
def get_vendor_analytics(
    shop_id: str,
    radius_km: float = Query(default=3.0, ge=0.5, le=25.0),
    vendor_ctx: tuple[User, Shop] = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    _, vendor_shop = vendor_ctx
    if str(shop_id) != str(vendor_shop.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only view analytics for your own shop.",
        )

    shop = (
        db.query(Shop)
        .options(joinedload(Shop.products))
        .filter(Shop.id == shop_id)
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    # Dynamically scoped around this vendor's own registered PostGIS coordinates
    top_searches = compute_local_search_trends(
        db, shop.latitude, shop.longitude, radius_km=radius_km
    )
    unmet_clusters, total_missed, clustering_engine = cluster_unmet_demand(
        db, shop.latitude, shop.longitude, radius_km=radius_km
    )

    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    local_logs = [
        log
        for log in db.query(SearchLog).all()
        if ensure_utc(log.created_at) >= cutoff
        and haversine_km(shop.latitude, shop.longitude, log.latitude, log.longitude) <= radius_km
    ]
    has_seed_data = any(bool(log.is_seed_data) for log in local_logs)

    stock_out_impact: list[StockOutImpactItem] = []
    for prod in shop.products:
        eff_status = compute_effective_status(prod)
        if eff_status in ("OUT_OF_STOCK", "UNCONFIRMED"):
            matched_searches = 0
            for log in local_logs:
                if match_products(log.query_raw, [prod]):
                    matched_searches += 1
            stock_out_impact.append(
                StockOutImpactItem(
                    product_id=prod.id,
                    product_name=prod.name,
                    effective_status=eff_status,
                    estimated_missed_searches=matched_searches,
                    minutes_since_update=compute_minutes_since_update(prod),
                )
            )

    stock_out_impact.sort(key=lambda item: item.estimated_missed_searches, reverse=True)

    action_hint, action_hint_source = get_cached_vendor_hint(
        db=db,
        shop_id=shop.id,
        shop_name=shop.name,
        clusters=unmet_clusters,
        stock_outs=[item.model_dump() for item in stock_out_impact],
        top_searches=top_searches,
    )

    return VendorAnalyticsResponse(
        shop_id=shop.id,
        shop_name=shop.name,
        shop_lat=float(shop.latitude),
        shop_lng=float(shop.longitude),
        radius_km=radius_km,
        profile_views=int(shop.profile_views),
        reliability_score=round(float(shop.reliability_score), 1),
        missed_demand_count=total_missed,
        total_searches_30d=len(local_logs),
        has_seed_data=has_seed_data,
        clustering_engine=clustering_engine,
        action_hint=action_hint,
        action_hint_source=action_hint_source,
        top_local_searches=top_searches,
        unmet_demand_clusters=unmet_clusters,
        stock_out_impact=stock_out_impact,
    )
