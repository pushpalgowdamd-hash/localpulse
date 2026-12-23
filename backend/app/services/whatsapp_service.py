import re
from urllib.parse import quote

_INDIAN_MOBILE_RE = re.compile(r"^[6-9]\d{9}$")
_PLACEHOLDER_RE = re.compile(r"^980000000\d$")


def normalize_indian_mobile(raw: str | None) -> str:
    """Validate and normalize an Indian 10-digit mobile number to `91XXXXXXXXXX`.

    Raises ValueError if empty, invalid format, or a known dummy placeholder (`980000000x`).
    """
    digits = re.sub(r"\D", "", raw or "")
    if len(digits) == 12 and digits.startswith("91"):
        digits = digits[2:]
    elif len(digits) == 11 and digits.startswith("0"):
        digits = digits[1:]

    if not _INDIAN_MOBILE_RE.match(digits):
        raise ValueError("Enter a valid 10-digit Indian mobile number (starting with 6-9).")
    if _PLACEHOLDER_RE.match(digits):
        raise ValueError("Placeholder numbers are not allowed. Enter a real 10-digit mobile number.")
    return f"91{digits}"


def is_valid_indian_whatsapp(raw: str | None) -> bool:
    try:
        normalize_indian_mobile(raw)
        return True
    except ValueError:
        return False


def build_whatsapp_reservation_url(
    whatsapp_number: str,
    shop_name: str,
    product_name: str,
    quantity: int,
    reference_code: str,
    customer_name: str | None = None,
) -> str:
    clean_phone = normalize_indian_mobile(whatsapp_number)
    buyer = customer_name.strip() if customer_name and customer_name.strip() else "a local customer"
    message = (
        f"Hello {shop_name}, I am {buyer}. "
        f"Please reserve {quantity} x {product_name} for 15 minutes pickup. "
        f"Ref: {reference_code}"
    )
    return f"https://wa.me/{clean_phone}?text={quote(message)}"
