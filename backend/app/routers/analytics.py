from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.auth import require_vendor
from app.database import get_db
from app.models import Shop, User
from app.schemas import VendorAnalyticsResponse
from app.services.gemini_service import (
    GeminiUnavailableError,
    analyze_demand_and_trends,
    evaluate_shop_reliability,
)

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

    reliability_score, reliability_explanation, _ = evaluate_shop_reliability(db, shop.id)

    try:
        ai_analytics = analyze_demand_and_trends(db, shop, radius_km=radius_km)
    except GeminiUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Gemini Analytics unavailable: {exc}",
        ) from exc

    return VendorAnalyticsResponse(
        shop_id=shop.id,
        shop_name=shop.name,
        shop_lat=float(shop.latitude),
        shop_lng=float(shop.longitude),
        radius_km=radius_km,
        profile_views=int(shop.profile_views),
        reliability_score=reliability_score,
        reliability_explanation=reliability_explanation,
        missed_demand_count=int(ai_analytics["missed_demand_count"]),
        total_searches_30d=int(ai_analytics["total_searches_30d"]),
        has_seed_data=bool(ai_analytics["has_seed_data"]),
        ai_source=str(ai_analytics["ai_source"]),
        action_hint=ai_analytics.get("action_hint"),
        top_local_searches=ai_analytics["top_local_searches"],
        unmet_demand_clusters=ai_analytics["unmet_demand_clusters"],
        stock_out_impact=ai_analytics["stock_out_impact"],
    )
