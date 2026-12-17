from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import text
from sqlalchemy.orm import Session, joinedload

from app.database import get_db
from app.ml.search_engine import match_products, normalize_text
from app.models import Product, SearchLog, Shop
from app.schemas import ProductOut, ShopDetailOut, ShopSummaryOut
from app.services.ttl_service import (
    compute_effective_status,
    compute_minutes_since_update,
    ensure_utc,
)

router = APIRouter(prefix="/shops", tags=["shops"])

STATUS_PRIORITY = {
    "IN_STOCK": 0,
    "LOW_STOCK": 1,
    "UNCONFIRMED": 2,
    "OUT_OF_STOCK": 3,
}


def serialize_product(product: Product, match_score: float | None = None) -> ProductOut:
    eff = compute_effective_status(product)
    mins = compute_minutes_since_update(product)
    return ProductOut(
        id=product.id,
        shop_id=product.shop_id,
        name=product.name,
        normalized_name=product.normalized_name,
        category=product.category,
        mrp=float(product.mrp),
        offer_price=float(product.offer_price) if product.offer_price is not None else None,
        is_festival_special=bool(product.is_festival_special),
        stock_status=product.stock_status,
        effective_status=eff,
        ttl_hours=product.ttl_hours,
        last_updated_at=ensure_utc(product.last_updated_at),
        minutes_since_update=mins,
        match_score=match_score,
    )


def pick_primary_status(products: list[ProductOut]) -> str:
    if not products:
        return "UNCONFIRMED"
    sorted_statuses = sorted(
        (p.effective_status for p in products),
        key=lambda s: STATUS_PRIORITY.get(s, 99),
    )
    return sorted_statuses[0]


@router.get("/nearby", response_model=list[ShopSummaryOut])
def get_nearby_shops(
    lat: float = Query(default=13.2793),
    lng: float = Query(default=77.6257),
    radius_km: float = Query(default=5.0, ge=0.1, le=50.0),
    q: str = Query(default=""),
    category: str | None = Query(default=None),
    offers_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    # Live PostGIS spatial query using ST_DWithin & ST_Distance on geography(Point, 4326)
    postgis_rows = db.execute(
        text(
            """
            SELECT id::text,
                   ROUND(
                     (ST_Distance(location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0)::numeric,
                     2
                   )::float AS distance_km
            FROM shops
            WHERE ST_DWithin(
                location,
                ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
                :radius_m
            )
            ORDER BY distance_km ASC;
            """
        ),
        {"lat": lat, "lng": lng, "radius_m": radius_km * 1000.0},
    ).all()

    distance_by_id = {row[0]: float(row[1]) for row in postgis_rows}
    if not distance_by_id:
        if q.strip():
            q_clean = q.strip()
            db.add(
                SearchLog(
                    query_raw=q_clean,
                    query_normalized=normalize_text(q_clean) or q_clean.lower(),
                    latitude=lat,
                    longitude=lng,
                    results_count=0,
                    is_seed_data=False,
                )
            )
            db.commit()
        return []

    shops = (
        db.query(Shop)
        .options(joinedload(Shop.products))
        .filter(Shop.id.in_(list(distance_by_id.keys())))
        .all()
    )

    q_clean = q.strip()
    q_norm = normalize_text(q_clean) if q_clean else ""

    results: list[tuple[float, int, float, ShopSummaryOut]] = []
    total_product_matches = 0

    for shop in shops:
        dist = distance_by_id.get(shop.id, 0.0)
        shop_products = list(shop.products)

        if category and category.lower() != "all":
            cat_lower = category.lower()
            shop_cat_match = cat_lower in shop.category.lower()
            cat_filtered_products = [
                p for p in shop_products if cat_lower in p.category.lower()
            ]
            if not shop_cat_match and not cat_filtered_products:
                continue
            working_products = cat_filtered_products if cat_filtered_products else shop_products
        else:
            working_products = shop_products

        if offers_only:
            offer_products = [
                p for p in working_products if p.offer_price is not None or p.is_festival_special
            ]
            if not offer_products:
                continue
            working_products = offer_products

        matched_serialized: list[ProductOut] = []
        best_score = 0.0

        if q_clean:
            scored_matches = match_products(q_clean, working_products)
            if not scored_matches:
                if q_norm and q_norm in normalize_text(shop.name):
                    matched_serialized = [serialize_product(p) for p in working_products[:3]]
                    best_score = 60.0
                else:
                    continue
            else:
                total_product_matches += len(scored_matches)
                best_score = scored_matches[0][1]
                matched_serialized = [
                    serialize_product(prod, match_score=score)
                    for prod, score in scored_matches
                ]
        else:
            all_serialized = [serialize_product(p) for p in working_products]
            all_serialized.sort(
                key=lambda p: (
                    STATUS_PRIORITY.get(p.effective_status, 99),
                    p.minutes_since_update,
                )
            )
            matched_serialized = all_serialized[:3]

        all_shop_prods_serialized = [serialize_product(p) for p in shop_products]
        primary = pick_primary_status(matched_serialized if q_clean else all_shop_prods_serialized)
        offers_count = sum(
            1 for p in shop_products if p.offer_price is not None or p.is_festival_special
        )

        summary = ShopSummaryOut(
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
            distance_km=dist,
            primary_status=primary,
            matched_products=matched_serialized,
            products_count=len(shop_products),
            offers_count=offers_count,
        )
        results.append((best_score, STATUS_PRIORITY.get(primary, 99), dist, summary))

    if q_clean:
        log = SearchLog(
            query_raw=q_clean,
            query_normalized=q_norm or q_clean.lower(),
            latitude=lat,
            longitude=lng,
            results_count=total_product_matches,
            is_seed_data=False,
        )
        db.add(log)
        db.commit()
        results.sort(key=lambda item: (item[1], -item[0], item[2]))
    else:
        results.sort(key=lambda item: item[2])

    return [item[3] for item in results]


@router.get("/{shop_id}", response_model=ShopDetailOut)
def get_shop_detail(shop_id: str, db: Session = Depends(get_db)):
    shop = (
        db.query(Shop)
        .options(joinedload(Shop.products))
        .filter(Shop.id == shop_id)
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    shop.profile_views = int(shop.profile_views) + 1
    db.commit()
    db.refresh(shop)

    serialized_products = [serialize_product(p) for p in shop.products]
    serialized_products.sort(
        key=lambda p: (STATUS_PRIORITY.get(p.effective_status, 99), p.name.lower())
    )

    return ShopDetailOut(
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
        created_at=ensure_utc(shop.created_at),
        products=serialized_products,
    )
