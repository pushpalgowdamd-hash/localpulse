from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.auth import get_current_user_optional
from app.database import get_db
from app.services.gemini_service import evaluate_shop_reliability
from app.models import Product, Shop, StockReport, User
from app.schemas import StockReportOut, StockReportRequest
from app.services.geo_service import haversine_meters
from app.services.ttl_service import ensure_utc

router = APIRouter(prefix="/reports", tags=["reports"])

MAX_REPORT_DISTANCE_METERS = 150.0


@router.post("/stock", response_model=StockReportOut, status_code=201)
def submit_stock_report(
    payload: StockReportRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_current_user_optional),
):
    product = db.query(Product).filter(Product.id == payload.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    shop = db.query(Shop).filter(Shop.id == product.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    distance_meters = round(
        haversine_meters(
            payload.reporter_lat,
            payload.reporter_lng,
            shop.latitude,
            shop.longitude,
        ),
        1,
    )

    if not payload.bypass_gps and distance_meters > MAX_REPORT_DISTANCE_METERS:
        raise HTTPException(
            status_code=400,
            detail=(
                f"GPS verification failed: you are {distance_meters:.0f}m away from "
                f"{shop.name}. Reports must be within {int(MAX_REPORT_DISTANCE_METERS)}m "
                f"(or enable Dev GPS Bypass for testing)."
            ),
        )

    report = StockReport(
        product_id=product.id,
        shop_id=shop.id,
        user_id=current_user.id if current_user else None,
        reported_status=payload.reported_status,
        reporter_lat=payload.reporter_lat,
        reporter_lng=payload.reporter_lng,
        distance_meters=distance_meters,
        status="PENDING",
    )
    db.add(report)

    # Transition product to UNCONFIRMED immediately per API contract
    product.stock_status = "UNCONFIRMED"
    db.flush()

    new_score, _, _ = evaluate_shop_reliability(db, shop.id)
    db.commit()
    db.refresh(report)

    return StockReportOut(
        id=report.id,
        product_id=report.product_id,
        product_name=product.name,
        shop_id=report.shop_id,
        shop_name=shop.name,
        reported_status=report.reported_status,
        distance_meters=report.distance_meters,
        status=report.status,
        created_at=ensure_utc(report.created_at),
        new_reliability_score=new_score,
    )
