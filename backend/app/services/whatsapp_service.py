from urllib.parse import quote


def build_whatsapp_reservation_url(
    whatsapp_number: str,
    shop_name: str,
    product_name: str,
    quantity: int,
    reference_code: str,
    customer_name: str | None = None,
) -> str:
    clean_phone = "".join(ch for ch in whatsapp_number if ch.isdigit())
    buyer = customer_name.strip() if customer_name and customer_name.strip() else "a local customer"
    message = (
        f"Hello {shop_name}, I am {buyer}. "
        f"Please reserve {quantity} x {product_name} for 15 minutes pickup. "
        f"Ref: {reference_code}"
    )
    return f"https://wa.me/{clean_phone}?text={quote(message)}"
