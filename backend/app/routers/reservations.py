import random
from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Product, Reservation, Shop
from app.schemas import ReservationRequest, ReservationResponse
from app.services.whatsapp_service import (
    build_whatsapp_reservation_url,
    is_valid_indian_whatsapp,
)

router = APIRouter(prefix="/reservations", tags=["reservations"])


def generate_reference_code(db: Session) -> str:
    for _ in range(10):
        code = f"RES-{random.randint(1000, 9999)}"
        exists = db.query(Reservation).filter(Reservation.reference_code == code).first()
        if not exists:
            return code
    return f"RES-{random.randint(10000, 99999)}"


@router.post("/whatsapp-link", response_model=ReservationResponse)
def create_whatsapp_reservation(
    payload: ReservationRequest,
    db: Session = Depends(get_db),
):
    product = db.query(Product).filter(Product.id == payload.product_id).first()
    if not product:
        raise HTTPException(status_code=404, detail="Product not found")

    shop = db.query(Shop).filter(Shop.id == payload.shop_id).first()
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")
    if bool(getattr(shop, "is_suspended", False)) or not bool(getattr(shop, "is_active", True)):
        raise HTTPException(
            status_code=403,
            detail="This shop has been permanently suspended by Admin.",
        )

    if product.shop_id != shop.id:
        raise HTTPException(status_code=400, detail="Product does not belong to specified shop")

    now = datetime.now(timezone.utc)
    expires_at = now + timedelta(minutes=15)
    ref_code = generate_reference_code(db)

    reservation = Reservation(
        reference_code=ref_code,
        product_id=product.id,
        shop_id=shop.id,
        customer_name=payload.customer_name or "Customer",
        quantity=payload.quantity,
        expires_at=expires_at,
    )
    db.add(reservation)
    db.commit()

    wa_url: str | None = None
    if is_valid_indian_whatsapp(shop.whatsapp_number):
        wa_url = build_whatsapp_reservation_url(
            whatsapp_number=shop.whatsapp_number,
            shop_name=shop.name,
            product_name=product.name,
            quantity=payload.quantity,
            reference_code=ref_code,
            customer_name=payload.customer_name,
        )

    return ReservationResponse(
        reference_code=ref_code,
        expires_in_minutes=15,
        expires_at=expires_at,
        whatsapp_url=wa_url,
    )
