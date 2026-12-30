from datetime import datetime, timezone
from fastapi import APIRouter, Body, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from app.auth import require_admin
from app.database import get_db
from app.services.gemini_service import evaluate_shop_reliability
from app.models import Product, Shop, StockReport, User
from app.routers.shops import (
    _extract_photo_urls,
    invalidate_nearby_cache,
    pick_primary_status,
    serialize_product,
)
from app.schemas import (
    AdminOverviewResponse,
    ReportResolveRequest,
    ShopSummaryOut,
    ShopVerifyRequest,
    ShopWhatsappUpdateRequest,
    StockReportOut,
)
from app.services.ttl_service import ensure_utc
from app.services.whatsapp_service import normalize_indian_mobile

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/overview", response_model=AdminOverviewResponse)
def get_admin_overview(
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    shops = db.query(Shop).options(joinedload(Shop.products)).order_by(Shop.name.asc()).all()
    reports = (
        db.query(StockReport)
        .options(joinedload(StockReport.product), joinedload(StockReport.shop))
        .order_by(StockReport.created_at.desc())
        .all()
    )

    shop_summaries: list[ShopSummaryOut] = []
    total_products = 0
    for shop in shops:
        prods = [serialize_product(p) for p in shop.products]
        total_products += len(prods)
        offers_count = sum(
            1 for p in shop.products if p.offer_price is not None or p.is_festival_special
        )
        photos = _extract_photo_urls(shop)
        shop_summaries.append(
            ShopSummaryOut(
                id=shop.id,
                vendor_id=shop.vendor_id,
                name=shop.name,
                owner_name=shop.owner_name,
                category=shop.category,
                address=shop.address,
                whatsapp_number=shop.whatsapp_number,
                latitude=shop.latitude,
                longitude=shop.longitude,
                open_hours=shop.open_hours or "07:00 AM - 09:30 PM",
                reliability_score=round(float(shop.reliability_score), 1),
                profile_views=int(shop.profile_views),
                is_verified=bool(shop.is_verified),
                is_active=bool(getattr(shop, "is_active", True)),
                is_suspended=bool(getattr(shop, "is_suspended", False)),
                photo_url=photos[0] if photos else None,
                photo_urls=photos,
                distance_km=None,
                primary_status=pick_primary_status(prods),
                matched_products=prods[:3],
                products_count=len(prods),
                offers_count=offers_count,
            )
        )

    report_outs = [
        StockReportOut(
            id=r.id,
            product_id=r.product_id,
            product_name=r.product.name if r.product else "Unknown Product",
            shop_id=r.shop_id,
            shop_name=r.shop.name if r.shop else "Unknown Shop",
            reported_status=r.reported_status,
            distance_meters=round(float(r.distance_meters), 1),
            status=r.status,
            created_at=ensure_utc(r.created_at),
            new_reliability_score=round(float(r.shop.reliability_score), 1) if r.shop else None,
        )
        for r in reports
    ]

    pending_reports = sum(1 for r in reports if r.status == "PENDING")
    verified_shops = sum(
        1 for s in shops if s.is_verified and not bool(getattr(s, "is_suspended", False))
    )
    suspended_shops = sum(1 for s in shops if bool(getattr(s, "is_suspended", False)))

    return AdminOverviewResponse(
        shops=shop_summaries,
        reports=report_outs,
        stats={
            "total_shops": len(shops),
            "verified_shops": verified_shops,
            "suspended_shops": suspended_shops,
            "pending_reports": pending_reports,
            "total_products": total_products,
        },
    )


@router.patch("/shops/{shop_id}/verify")
def verify_shop(
    shop_id: str,
    payload: ShopVerifyRequest | None = Body(default=None),
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    if payload and payload.is_verified is not None:
        shop.is_verified = payload.is_verified
    else:
        shop.is_verified = not bool(shop.is_verified)

    if shop.is_verified:
        shop.is_active = True
        shop.is_suspended = False

    db.commit()
    invalidate_nearby_cache()
    db.refresh(shop)
    return {
        "id": shop.id,
        "name": shop.name,
        "is_verified": bool(shop.is_verified),
        "is_active": bool(shop.is_active),
        "is_suspended": bool(shop.is_suspended),
    }


@router.post("/shops/{shop_id}/suspend")
def suspend_shop(
    shop_id: str,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    shop.is_suspended = True
    shop.is_active = False
    shop.is_verified = False
    db.commit()
    invalidate_nearby_cache()
    db.refresh(shop)
    return {
        "id": shop.id,
        "name": shop.name,
        "is_verified": False,
        "is_active": False,
        "is_suspended": True,
    }


@router.patch("/shops/{shop_id}/whatsapp")
def admin_update_shop_whatsapp(
    shop_id: str,
    payload: ShopWhatsappUpdateRequest,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    try:
        clean_wa = normalize_indian_mobile(payload.whatsapp_number)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    shop.whatsapp_number = clean_wa
    db.commit()
    invalidate_nearby_cache()
    db.refresh(shop)
    return {
        "id": shop.id,
        "name": shop.name,
        "whatsapp_number": shop.whatsapp_number,
    }


@router.patch("/reports/{report_id}", response_model=StockReportOut)
def resolve_stock_report(
    report_id: str,
    payload: ReportResolveRequest,
    _: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    report = (
        db.query(StockReport)
        .options(joinedload(StockReport.product), joinedload(StockReport.shop))
        .filter(StockReport.id == report_id)
        .first()
    )
    if not report:
        raise HTTPException(status_code=404, detail="Report not found")

    report.status = payload.status
    product = db.query(Product).filter(Product.id == report.product_id).first()
    if product:
        if payload.status == "VERIFIED":
            product.stock_status = report.reported_status
            product.last_updated_at = datetime.now(timezone.utc)
        elif payload.status == "DISMISSED" and product.stock_status == "UNCONFIRMED":
            product.stock_status = "IN_STOCK"
            product.last_updated_at = datetime.now(timezone.utc)

    db.flush()
    new_score, _, _ = evaluate_shop_reliability(db, report.shop_id)
    db.commit()
    invalidate_nearby_cache()
    db.refresh(report)

    return StockReportOut(
        id=report.id,
        product_id=report.product_id,
        product_name=report.product.name if report.product else None,
        shop_id=report.shop_id,
        shop_name=report.shop.name if report.shop else None,
        reported_status=report.reported_status,
        distance_meters=round(float(report.distance_meters), 1),
        status=report.status,
        created_at=ensure_utc(report.created_at),
        new_reliability_score=new_score,
    )
