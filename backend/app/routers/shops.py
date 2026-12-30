import re
import threading
import time
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import text
from sqlalchemy.exc import IntegrityError, SQLAlchemyError
from sqlalchemy.orm import Session, joinedload

from app.auth import create_access_token, get_current_user_optional, require_vendor
from app.database import get_db
from app.services.gemini_service import (
    GeminiUnavailableError,
    normalize_simple,
    search_catalog,
)
from app.models import Product, SearchLog, Shop, User
from app.schemas import (
    ProductOut,
    ShopDetailOut,
    ShopRegisterRequest,
    ShopRegisterResponse,
    ShopSummaryOut,
    ShopWhatsappUpdateRequest,
    UserOut,
)
from app.services.whatsapp_service import normalize_indian_mobile
from app.services.ttl_service import (
    compute_effective_status,
    compute_minutes_since_update,
    ensure_utc,
)

router = APIRouter(prefix="/shops", tags=["shops"])

_NEARBY_CACHE_TTL_S = 25.0
_nearby_cache_lock = threading.Lock()
_nearby_cache: dict[tuple, tuple[float, list[ShopSummaryOut], str]] = {}


def invalidate_nearby_cache() -> None:
    """Immediately clear the nearby shops TTL cache after any inventory or shop mutation."""
    with _nearby_cache_lock:
        _nearby_cache.clear()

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
        brand=getattr(product, "brand", None),
        quantity=getattr(product, "quantity", None),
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


def _extract_photo_urls(shop: Shop) -> list[str]:
    urls: list[str] = []
    raw_list = getattr(shop, "photo_urls", None) or []
    if isinstance(raw_list, list):
        for item in raw_list:
            if isinstance(item, str) and item.strip():
                urls.append(item.strip())
    single = getattr(shop, "photo_url", None)
    if isinstance(single, str) and single.strip() and single.strip() not in urls:
        urls.insert(0, single.strip())
    return urls


def pick_primary_status(products: list[ProductOut]) -> str:
    if not products:
        return "UNCONFIRMED"
    sorted_statuses = sorted(
        (p.effective_status for p in products),
        key=lambda s: STATUS_PRIORITY.get(s, 99),
    )
    return sorted_statuses[0]


def _normalize_phone(raw: str) -> str:
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 10:
        return f"91{digits}"
    return digits or raw.strip()


def _query_postgis_within(db: Session, lat: float, lng: float, radius_km: float):
    return db.execute(
        text(
            """
            SELECT id::text,
                   ROUND(
                     (ST_Distance(location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0)::numeric,
                     2
                   )::float AS distance_km
            FROM shops
            WHERE is_suspended = FALSE
              AND is_active = TRUE
              AND ST_DWithin(
                location,
                ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography,
                :radius_m
            )
            ORDER BY distance_km ASC;
            """
        ),
        {"lat": lat, "lng": lng, "radius_m": radius_km * 1000.0},
    ).all()


@router.get("/nearby", response_model=list[ShopSummaryOut])
def get_nearby_shops(
    response: Response,
    lat: float = Query(default=13.2793),
    lng: float = Query(default=77.6257),
    radius_km: float = Query(default=5.0, ge=0.1, le=200.0),
    auto_expand: bool = Query(default=True),
    q: str = Query(default=""),
    category: str | None = Query(default=None),
    offers_only: bool = Query(default=False),
    db: Session = Depends(get_db),
):
    q_key = q.strip()
    cache_key = None
    if not q_key:
        cache_key = (
            round(lat, 3),
            round(lng, 3),
            round(radius_km, 2),
            bool(auto_expand),
            (category or "").strip().lower(),
            bool(offers_only),
        )
        now_mono = time.monotonic()
        with _nearby_cache_lock:
            cached = _nearby_cache.get(cache_key)
            if cached and (now_mono - cached[0]) < _NEARBY_CACHE_TTL_S:
                response.headers["X-Matched-Radius-Km"] = cached[2]
                response.headers["X-Nearby-Cache"] = "HIT"
                return cached[1]

    matched_radius_label = str(radius_km)
    postgis_rows = _query_postgis_within(db, lat, lng, radius_km)

    # Progressive PostGIS auto-radius expansion: requested -> 1 -> 3 -> 10 -> nearest available
    if not postgis_rows and auto_expand:
        for candidate_km in (1.0, 3.0, 10.0, 25.0):
            if candidate_km <= radius_km:
                continue
            postgis_rows = _query_postgis_within(db, lat, lng, candidate_km)
            if postgis_rows:
                matched_radius_label = str(candidate_km)
                break

        if not postgis_rows:
            postgis_rows = db.execute(
                text(
                    """
                    SELECT id::text,
                           ROUND(
                             (ST_Distance(location, ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography) / 1000.0)::numeric,
                             2
                           )::float AS distance_km
                    FROM shops
                    WHERE is_suspended = FALSE
                      AND is_active = TRUE
                    ORDER BY location <-> ST_SetSRID(ST_MakePoint(:lng, :lat), 4326)::geography
                    LIMIT 20;
                    """
                ),
                {"lat": lat, "lng": lng},
            ).all()
            if postgis_rows:
                matched_radius_label = "nearest"

    response.headers["X-Matched-Radius-Km"] = matched_radius_label

    distance_by_id = {row[0]: float(row[1]) for row in postgis_rows}
    if not distance_by_id:
        if q.strip():
            q_clean = q.strip()
            db.add(
                SearchLog(
                    query_raw=q_clean,
                    query_normalized=normalize_simple(q_clean) or q_clean.lower(),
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
        .filter(
            Shop.id.in_(list(distance_by_id.keys())),
            Shop.is_suspended.is_(False),
            Shop.is_active.is_(True),
        )
        .all()
    )

    q_clean = q.strip()
    q_norm = normalize_simple(q_clean) if q_clean else ""
    ai_matches_by_id: dict[str, float] = {}
    canonical_query = q_clean
    ai_source = "none"

    # Pre-filter shop working products by category / offers_only first
    working_by_shop: dict[str, list[Product]] = {}
    candidate_products_all: list[Product] = []
    for shop in shops:
        shop_products = list(shop.products)
        if category and category.lower() != "all":
            cat_lower = category.lower()
            shop_cat_match = cat_lower in shop.category.lower()
            cat_filtered = [p for p in shop_products if cat_lower in p.category.lower()]
            if not shop_cat_match and not cat_filtered:
                continue
            working = cat_filtered if cat_filtered else shop_products
        else:
            working = shop_products

        if offers_only:
            offer_products = [
                p for p in working if p.offer_price is not None or p.is_festival_special
            ]
            if not offer_products:
                continue
            working = offer_products

        working_by_shop[shop.id] = working
        candidate_products_all.extend(working)

    # Single unified Gemini Semantic Search call across the entire nearby catalog
    if q_clean:
        try:
            ai_matches, canonical_query, ai_source = search_catalog(
                q_clean, candidate_products_all
            )
        except GeminiUnavailableError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Gemini Semantic Search unavailable: {exc}",
            ) from exc
        ai_matches_by_id = {str(prod.id): score for prod, score in ai_matches}
        response.headers["X-Search-Source"] = ai_source
        if canonical_query:
            response.headers["X-Canonical-Query"] = canonical_query[:200]

    results: list[tuple[float, int, float, ShopSummaryOut]] = []
    total_product_matches = 0

    for shop in shops:
        if shop.id not in working_by_shop:
            continue
        dist = distance_by_id.get(shop.id, 0.0)
        shop_products = list(shop.products)
        working_products = working_by_shop[shop.id]

        matched_serialized: list[ProductOut] = []
        best_score = 0.0

        if q_clean:
            scored_matches = [
                (p, ai_matches_by_id[str(p.id)])
                for p in working_products
                if str(p.id) in ai_matches_by_id
            ]
            scored_matches.sort(key=lambda pair: pair[1], reverse=True)
            if not scored_matches:
                if q_norm and q_norm in normalize_simple(shop.name):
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
            matched_serialized = all_serialized[:4]

        all_shop_prods_serialized = [serialize_product(p) for p in shop_products]
        primary = pick_primary_status(matched_serialized if q_clean else all_shop_prods_serialized)
        offers_count = sum(
            1 for p in shop_products if p.offer_price is not None or p.is_festival_special
        )

        photo_urls = _extract_photo_urls(shop)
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
            photo_url=photo_urls[0] if photo_urls else None,
            photo_urls=photo_urls,
            distance_km=dist,
            primary_status=primary,
            matched_products=matched_serialized,
            products_count=len(shop_products),
            offers_count=offers_count,
        )
        results.append((best_score, STATUS_PRIORITY.get(primary, 99), dist, summary))

    if q_clean:
        log = SearchLog(
            query_raw=q_clean[:190],
            query_normalized=(normalize_simple(canonical_query) or q_norm or q_clean.lower())[:190],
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

    payload = [item[3] for item in results]
    if cache_key is not None:
        with _nearby_cache_lock:
            if len(_nearby_cache) > 128:
                _nearby_cache.clear()
            _nearby_cache[cache_key] = (time.monotonic(), payload, matched_radius_label)
        response.headers["X-Nearby-Cache"] = "MISS"
    return payload


@router.post("/register", response_model=ShopRegisterResponse, status_code=status.HTTP_201_CREATED)
def register_vendor_shop(
    payload: ShopRegisterRequest,
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_current_user_optional),
):
    clean_phone = _normalize_phone(payload.phone)
    clean_wa = _normalize_phone(payload.whatsapp_number or payload.phone)
    clean_name = payload.name.strip()

    existing_shop = db.query(Shop).filter(Shop.name.ilike(clean_name)).first()
    if existing_shop:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A shop with this name is already registered.",
        )

    try:
        if current_user is not None:
            linked = db.query(Shop).filter(Shop.vendor_id == current_user.id).first()
            if linked:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="Your account already has a registered shop.",
                )
            user = current_user
            if user.role != "admin":
                user.role = "vendor"
            if not user.phone:
                phone_owner = db.query(User).filter(User.phone == clean_phone, User.id != user.id).first()
                if not phone_owner:
                    user.phone = clean_phone
            if payload.owner_name.strip():
                user.name = payload.owner_name.strip()
        else:
            existing_user = db.query(User).filter(User.phone == clean_phone).first()
            if existing_user:
                if existing_user.role == "vendor":
                    linked = db.query(Shop).filter(Shop.vendor_id == existing_user.id).first()
                    if linked:
                        raise HTTPException(
                            status_code=status.HTTP_409_CONFLICT,
                            detail="This phone number is already linked to a registered shop.",
                        )
                user = existing_user
                user.role = "vendor"
                user.name = payload.owner_name.strip()
            else:
                user = User(
                    name=payload.owner_name.strip(),
                    phone=clean_phone,
                    role="vendor",
                )
                db.add(user)
                db.flush()

        clean_photos = [u.strip() for u in (payload.photo_urls or []) if isinstance(u, str) and u.strip()][:8]
        shop = Shop(
            vendor_id=user.id,
            name=clean_name,
            owner_name=payload.owner_name.strip(),
            category=payload.category.strip(),
            address=payload.address.strip(),
            whatsapp_number=clean_wa,
            latitude=payload.latitude,
            longitude=payload.longitude,
            open_hours=payload.open_hours.strip() or "07:00 AM - 09:30 PM",
            reliability_score=85.0,
            profile_views=0,
            is_verified=False,
            photo_url=clean_photos[0] if clean_photos else None,
            photo_urls=clean_photos,
        )
        db.add(shop)
        # Note: `shops.location` is a PostgreSQL GENERATED ALWAYS column computed from (longitude, latitude).
        db.commit()
        invalidate_nearby_cache()
        db.refresh(user)
        db.refresh(shop)
    except HTTPException:
        db.rollback()
        raise
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="A shop or account with these details already exists.",
        ) from exc
    except SQLAlchemyError as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Database error while registering shop: {exc.__class__.__name__}",
        ) from exc
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Could not register shop: {exc}",
        ) from exc

    token = create_access_token({"sub": user.id, "role": user.role, "shop_id": shop.id})
    user_out = UserOut(
        id=user.id,
        name=user.name,
        email=user.email,
        phone=user.phone,
        avatar_url=user.avatar_url,
        role=user.role,
        shop_id=shop.id,
    )
    shop_photos = _extract_photo_urls(shop)
    shop_out = ShopDetailOut(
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
        photo_url=shop_photos[0] if shop_photos else None,
        photo_urls=shop_photos,
        created_at=ensure_utc(shop.created_at),
        products=[],
    )
    return ShopRegisterResponse(
        access_token=token,
        user=user_out,
        shop=shop_out,
    )


@router.patch("/{shop_id}", response_model=ShopDetailOut)
def update_vendor_shop_whatsapp(
    shop_id: str,
    payload: ShopWhatsappUpdateRequest,
    vendor_ctx: tuple[User, Shop] = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    _, vendor_shop = vendor_ctx
    if str(shop_id) != str(vendor_shop.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only update your own shop.",
        )

    try:
        clean_wa = normalize_indian_mobile(payload.whatsapp_number)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    shop = (
        db.query(Shop)
        .options(joinedload(Shop.products))
        .filter(Shop.id == shop_id)
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    shop.whatsapp_number = clean_wa
    db.commit()
    invalidate_nearby_cache()
    db.refresh(shop)

    serialized_products = [serialize_product(p) for p in shop.products]
    serialized_products.sort(
        key=lambda p: (STATUS_PRIORITY.get(p.effective_status, 99), p.name.lower())
    )
    shop_photos = _extract_photo_urls(shop)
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
        photo_url=shop_photos[0] if shop_photos else None,
        photo_urls=shop_photos,
        created_at=ensure_utc(shop.created_at),
        products=serialized_products,
    )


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
    if bool(getattr(shop, "is_suspended", False)) or not bool(getattr(shop, "is_active", True)):
        raise HTTPException(
            status_code=403,
            detail="This shop has been permanently suspended by Admin.",
        )

    shop.profile_views = int(shop.profile_views) + 1
    db.commit()
    db.refresh(shop)

    serialized_products = [serialize_product(p) for p in shop.products]
    serialized_products.sort(
        key=lambda p: (STATUS_PRIORITY.get(p.effective_status, 99), p.name.lower())
    )

    shop_photos = _extract_photo_urls(shop)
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
        photo_url=shop_photos[0] if shop_photos else None,
        photo_urls=shop_photos,
        created_at=ensure_utc(shop.created_at),
        products=serialized_products,
    )
