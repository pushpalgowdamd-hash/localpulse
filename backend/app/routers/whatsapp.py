from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.auth import require_vendor
from app.database import get_db
from app.models import Shop, User, WhatsappUpdateLog
from app.routers.shops import invalidate_nearby_cache, serialize_product
from app.schemas import WhatsappLogOut, WhatsappWebhookRequest, WhatsappWebhookResponse
from app.services.gemini_service import (
    GeminiUnavailableError,
    evaluate_shop_reliability,
    parse_vendor_update,
)
from app.services.ttl_service import ensure_utc

router = APIRouter(prefix="/whatsapp", tags=["whatsapp"])

STATUS_LABELS = {
    "IN_STOCK": "In Stock",
    "LOW_STOCK": "Low Stock",
    "OUT_OF_STOCK": "Out of Stock",
    "UNCONFIRMED": "Unconfirmed",
}


@router.post("/webhook", response_model=WhatsappWebhookResponse)
def whatsapp_stock_webhook(
    payload: WhatsappWebhookRequest,
    vendor_ctx: tuple[User, Shop] = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    _, vendor_shop = vendor_ctx
    if str(payload.shop_id) != str(vendor_shop.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only post stock updates for your own shop.",
        )

    shop = (
        db.query(Shop)
        .options(joinedload(Shop.products))
        .filter(Shop.id == payload.shop_id)
        .first()
    )
    if not shop:
        raise HTTPException(status_code=404, detail="Shop not found")

    try:
        matched_product, parsed, ai_source = parse_vendor_update(payload.message, shop.products)
    except GeminiUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Gemini WhatsApp parser unavailable: {exc}",
        ) from exc

    now = datetime.now(timezone.utc)

    if not matched_product or not parsed.status:
        detected = f" (parsed item: {parsed.normalized_name})" if parsed.normalized_name else ""
        bot_reply = (
            f"Could not match a catalog item in {shop.name} for "
            f'"{payload.message}"{detected}. Example: "curd, 2 packets left" or "haalu out".'
        )
        log = WhatsappUpdateLog(
            shop_id=shop.id,
            sender_phone=payload.sender_phone or shop.whatsapp_number,
            raw_message=payload.message,
            matched_product_id=matched_product.id if matched_product else None,
            parsed_quantity=parsed.quantity,
            parsed_status=parsed.status,
            parser_source=ai_source,
            bot_reply=bot_reply,
            created_at=now,
        )
        db.add(log)
        db.commit()
        return WhatsappWebhookResponse(
            matched=False,
            shop_id=shop.id,
            shop_name=shop.name,
            matched_product_id=matched_product.id if matched_product else None,
            matched_product_name=matched_product.name if matched_product else None,
            parsed_product_text=parsed.normalized_name,
            parsed_brand=parsed.brand,
            parsed_quantity=parsed.quantity,
            parsed_status=parsed.status,
            ai_source=ai_source,
            parser_source=ai_source,
            bot_reply=bot_reply,
            product=None,
        )

    matched_product.stock_status = parsed.status
    if parsed.quantity is not None:
        matched_product.quantity = parsed.quantity
    if parsed.brand and not matched_product.brand:
        matched_product.brand = parsed.brand
    matched_product.last_updated_at = now
    db.flush()

    evaluate_shop_reliability(db, shop.id, now=now)

    qty_note = f" (qty: {parsed.quantity})" if parsed.quantity is not None else ""
    status_label = STATUS_LABELS.get(parsed.status, parsed.status)
    bot_reply = (
        f"Confirmed: {matched_product.name} at {shop.name} updated to {status_label}{qty_note}."
    )

    log = WhatsappUpdateLog(
        shop_id=shop.id,
        sender_phone=payload.sender_phone or shop.whatsapp_number,
        raw_message=payload.message,
        matched_product_id=matched_product.id,
        parsed_quantity=parsed.quantity,
        parsed_status=parsed.status,
        parser_source=ai_source,
        bot_reply=bot_reply,
        created_at=now,
    )
    db.add(log)
    db.commit()
    invalidate_nearby_cache()
    db.refresh(matched_product)

    return WhatsappWebhookResponse(
        matched=True,
        shop_id=shop.id,
        shop_name=shop.name,
        matched_product_id=matched_product.id,
        matched_product_name=matched_product.name,
        parsed_product_text=parsed.normalized_name,
        parsed_brand=parsed.brand,
        parsed_quantity=parsed.quantity,
        parsed_status=parsed.status,
        ai_source=ai_source,
        parser_source=ai_source,
        bot_reply=bot_reply,
        product=serialize_product(matched_product),
    )


@router.get("/logs", response_model=list[WhatsappLogOut])
def get_whatsapp_logs(
    shop_id: str | None = Query(default=None),
    limit: int = Query(default=15, ge=1, le=100),
    vendor_ctx: tuple[User, Shop] = Depends(require_vendor),
    db: Session = Depends(get_db),
):
    _, vendor_shop = vendor_ctx
    target_shop_id = shop_id or str(vendor_shop.id)
    if str(target_shop_id) != str(vendor_shop.id):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: you can only view WhatsApp logs for your own shop.",
        )

    logs = (
        db.query(WhatsappUpdateLog)
        .options(joinedload(WhatsappUpdateLog.matched_product))
        .filter(WhatsappUpdateLog.shop_id == target_shop_id)
        .order_by(WhatsappUpdateLog.created_at.desc())
        .limit(limit)
        .all()
    )

    return [
        WhatsappLogOut(
            id=log.id,
            shop_id=log.shop_id,
            sender_phone=log.sender_phone,
            raw_message=log.raw_message,
            matched_product_id=log.matched_product_id,
            matched_product_name=log.matched_product.name if log.matched_product else None,
            parsed_quantity=log.parsed_quantity,
            parsed_status=log.parsed_status,
            parser_source=log.parser_source,
            bot_reply=log.bot_reply,
            created_at=ensure_utc(log.created_at),
        )
        for log in logs
    ]
