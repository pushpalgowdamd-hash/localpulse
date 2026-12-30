from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.auth import require_vendor
from app.database import get_db
from app.services.gemini_service import evaluate_shop_reliability, normalize_simple
from app.models import Product, Shop, User
from app.routers.shops import invalidate_nearby_cache, serialize_product
from app.schemas import (
    ConfirmAllResponse,
    ProductCreate,
    ProductOut,
    ProductStatusUpdate,
)

router = APIRouter(tags=["products"])


@router.patch("/products/{product_id}/status", response_model=ProductOut)
def update_product_status(
    product_id: str,
    payload: ProductStatusUpdate,
    vendor_ctx: tuple[User, Shop] = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    _, vendor_shop = vendor_ctx
    product = db.query(Product).filter(Product.id == product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    if str(product.shop_id) != str(vendor_shop.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only modify products in your own shop.",
        )

    product.stock_status = payload.stock_status
    product.last_updated_at = datetime.now(timezone.utc)
    db.flush()

    evaluate_shop_reliability(db, product.shop_id)
    db.commit()
    invalidate_nearby_cache()
    db.refresh(product)
    return serialize_product(product)


@router.post("/shops/{shop_id}/confirm-all", response_model=ConfirmAllResponse)
def confirm_all_stock(
    shop_id: str,
    vendor_ctx: tuple[User, Shop] = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    _, vendor_shop = vendor_ctx
    if str(shop_id) != str(vendor_shop.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only confirm stock for your own shop.",
        )

    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    now = datetime.now(timezone.utc)
    products = db.query(Product).filter(Product.shop_id == shop_id).all()
    confirmed_count = 0

    for prod in products:
        if prod.stock_status in ("IN_STOCK", "LOW_STOCK"):
            prod.last_updated_at = now
            confirmed_count += 1

    db.flush()
    score, _, _ = evaluate_shop_reliability(db, shop_id, now=now)
    db.commit()
    invalidate_nearby_cache()

    return ConfirmAllResponse(
        shop_id=shop_id,
        confirmed_count=confirmed_count,
        reliability_score=score,
        confirmed_at=now,
    )


@router.post("/shops/{shop_id}/products", response_model=ProductOut, status_code=201)
def create_product(
    shop_id: str,
    payload: ProductCreate,
    vendor_ctx: tuple[User, Shop] = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    _, vendor_shop = vendor_ctx
    if str(shop_id) != str(vendor_shop.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only add products to your own shop.",
        )

    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    if payload.offer_price is not None and payload.offer_price > payload.mrp:
        raise HTTPException(
            status_code=400,
            detail="Offer price cannot exceed MRP.",
        )

    product = Product(
        shop_id=shop_id,
        name=payload.name.strip(),
        normalized_name=normalize_simple(payload.name),
        category=payload.category.strip(),
        brand=payload.brand.strip() if payload.brand else None,
        quantity=payload.quantity,
        mrp=payload.mrp,
        offer_price=payload.offer_price,
        is_festival_special=payload.is_festival_special,
        stock_status=payload.stock_status,
        ttl_hours=payload.ttl_hours,
        last_updated_at=datetime.now(timezone.utc),
    )
    db.add(product)
    db.flush()
    evaluate_shop_reliability(db, shop_id)
    db.commit()
    invalidate_nearby_cache()
    db.refresh(product)
    return serialize_product(product)
