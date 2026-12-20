from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session, joinedload

from app.auth import require_vendor
from app.database import get_db
from app.ml.reliability import compute_shop_reliability
from app.models import Shop, User, WhatsappUpdateLog
from app.routers.shops import serialize_product
from app.schemas import WhatsappLogOut, WhatsappWebhookRequest, WhatsappWebhookResponse
from app.services.llm_parser import parse_update_with_llm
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

    parsed = parse_update_with_llm(payload.message, shop.products)
    now = datetime.now(timezone.utc)

    if not parsed.matched_product or not parsed.parsed_status:
        detected = f" (parsed item: {parsed.parsed_product_text})" if parsed.parsed_product_text else ""
        bot_reply = (
            f"Could not match an existing catalog item in {shop.name} for "
            f'"{payload.message}"{detected}. Example: "curd, 2 packets left" or "haalu out".'
        )
        log = WhatsappUpdateLog(
            shop_id=shop.id,
            sender_phone=payload.sender_phone or shop.whatsapp_number,
            raw_message=payload.message,
            matched_product_id=parsed.matched_product.id if parsed.matched_product else None,
            parsed_quantity=parsed.parsed_quantity,
            parsed_status=parsed.parsed_status,
            parser_source=parsed.parser_source,
            bot_reply=bot_reply,
            created_at=now,
        )
        db.add(log)
        db.commit()
        return WhatsappWebhookResponse(
            matched=False,
            shop_id=shop.id,
            shop_name=shop.name,
            matched_product_id=parsed.matched_product.id if parsed.matched_product else None,
            matched_product_name=parsed.matched_product.name if parsed.matched_product else None,
            parsed_product_text=parsed.parsed_product_text,
            parsed_brand=parsed.parsed_brand,
            parsed_quantity=parsed.parsed_quantity,
            parsed_status=parsed.parsed_status,
            parser_source=parsed.parser_source,
            bot_reply=bot_reply,
            product=None,
        )

    product = parsed.matched_product
    product.stock_status = parsed.parsed_status
    if parsed.parsed_quantity is not None:
        product.quantity = parsed.parsed_quantity
    if parsed.parsed_brand and not product.brand:
        product.brand = parsed.parsed_brand
    product.last_updated_at = now
    db.flush()

    compute_shop_reliability(db, shop.id, now=now)

    qty_note = f" (qty: {parsed.parsed_quantity})" if parsed.parsed_quantity is not None else ""
    status_label = STATUS_LABELS.get(parsed.parsed_status, parsed.parsed_status)
    bot_reply = (
        f"Confirmed: {product.name} at {shop.name} updated to {status_label}{qty_note}."
    )

    log = WhatsappUpdateLog(
        shop_id=shop.id,
        sender_phone=payload.sender_phone or shop.whatsapp_number,
        raw_message=payload.message,
        matched_product_id=product.id,
        parsed_quantity=parsed.parsed_quantity,
        parsed_status=parsed.parsed_status,
        parser_source=parsed.parser_source,
        bot_reply=bot_reply,
        created_at=now,
    )
    db.add(log)
    db.commit()
    db.refresh(product)

    return WhatsappWebhookResponse(
        matched=True,
        shop_id=shop.id,
        shop_name=shop.name,
        matched_product_id=product.id,
        matched_product_name=product.name,
        parsed_product_text=parsed.parsed_product_text,
        parsed_brand=parsed.parsed_brand,
        parsed_quantity=parsed.parsed_quantity,
        parsed_status=parsed.parsed_status,
        parser_source=parsed.parser_source,
        bot_reply=bot_reply,
        product=serialize_product(product),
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
