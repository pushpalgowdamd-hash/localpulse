import re
from dataclasses import dataclass
from typing import Iterable, Optional
from rapidfuzz import fuzz

from app.ml.search_engine import SYNONYM_MAP, normalize_text

OUT_KEYWORDS = {"khali", "finished", "out", "empty", "over", "unavailable", "nil", "none"}
IN_KEYWORDS = {"in", "restocked", "available", "fresh", "arrived", "refilled", "full", "yes"}
LOW_KEYWORDS = {"low", "few", "limited", "running"}


@dataclass
class ParsedWhatsappUpdate:
    matched_product: Optional[object]
    parsed_quantity: Optional[int]
    parsed_status: Optional[str]


def parse_whatsapp_message(message: str, products: Iterable) -> ParsedWhatsappUpdate:
    """
    Parse vendor WhatsApp stock update using RapidFuzz + regex + local synonym map.
    Supports quantity rules:
      - qty == 0 -> OUT_OF_STOCK
      - 1 <= qty <= 3 -> LOW_STOCK
      - qty > 3 -> IN_STOCK
    Falls back to keyword matching (khali/finished/out -> OUT_OF_STOCK, in/restocked/available -> IN_STOCK).
    """
    raw = (message or "").strip().lower()
    product_list = list(products)
    if not raw or not product_list:
        return ParsedWhatsappUpdate(None, None, None)

    # Extract quantity if explicitly mentioned alongside units/stock words or standalone
    qty: Optional[int] = None
    qty_match = re.search(
        r"\b(\d+)\s*(?:pkts?|packets?|pcs?|pieces?|kg|g|ltr|litres?|l|boxes?|plates?|units?|left|remaining|only)?\b",
        raw,
    )
    # Ignore numeric weights that are part of product name like 500ml, 500g, 250g, 400g, 5kg, 1kg
    if qty_match:
        span_end = qty_match.end()
        tail = raw[qty_match.start(1):span_end]
        if not re.match(r"^(?:500ml|500g|250g|400g|5kg|1kg|2\s*pcs)$", tail):
            # Prefer explicit count phrases when available
            explicit_qty = re.search(
                r"(?:,\s*|:\s*|\b)(\d+)\s*(?:packets?|pkts?|pcs?|pieces?|units?|boxes?|plates?|left|remaining|only)\b",
                raw,
            )
            if explicit_qty:
                qty = int(explicit_qty.group(1))
            else:
                standalone = re.search(r"(?:^|[\s,])(\d{1,3})(?:$|[\s,])", raw)
                if standalone:
                    qty = int(standalone.group(1))

    tokens = [t for t in re.sub(r"[^\w\s]", " ", raw).split() if t]
    mapped_tokens = []
    for t in tokens:
        mapped_tokens.extend(SYNONYM_MAP.get(t, t).split())

    token_set = set(tokens) | set(mapped_tokens)

    # Determine status
    parsed_status: Optional[str] = None
    if qty is not None:
        if qty <= 0:
            parsed_status = "OUT_OF_STOCK"
        elif qty <= 3:
            parsed_status = "LOW_STOCK"
        else:
            parsed_status = "IN_STOCK"

    if parsed_status is None:
        if token_set & OUT_KEYWORDS:
            parsed_status = "OUT_OF_STOCK"
        elif token_set & LOW_KEYWORDS:
            parsed_status = "LOW_STOCK"
        elif token_set & IN_KEYWORDS:
            parsed_status = "IN_STOCK"

    if parsed_status is None and "left" in token_set:
        parsed_status = "LOW_STOCK"

    # Strip status/noise words to isolate product phrase for fuzzy matching
    stop_words = OUT_KEYWORDS | IN_KEYWORDS | LOW_KEYWORDS | {
        "left", "remaining", "only", "packet", "packets", "pkt", "pkts",
        "piece", "pieces", "pcs", "stock", "is", "are", "now", "today", "hai",
    }
    product_query_tokens = [
        t for t in mapped_tokens if t not in stop_words and not t.isdigit()
    ]
    product_query = " ".join(product_query_tokens).strip() or normalize_text(raw)

    best_product = None
    best_score = 0.0
    for prod in product_list:
        p_norm = prod.normalized_name or normalize_text(prod.name)
        score_set = float(fuzz.token_set_ratio(product_query, p_norm))
        score_partial = float(fuzz.partial_ratio(product_query, p_norm))
        score_tok = max(
            (float(fuzz.ratio(qt, pt)) for qt in product_query_tokens for pt in p_norm.split()),
            default=0.0,
        )
        combined = max(score_set, 0.7 * score_partial + 0.3 * score_tok, score_tok)
        if combined > best_score:
            best_score = combined
            best_product = prod

    if best_score < 60.0:
        return ParsedWhatsappUpdate(None, qty, parsed_status)

    # Default status to IN_STOCK only if we didn't find one? No, default to IN_STOCK if user just said product name? Better require explicit status/qty, else default None
    return ParsedWhatsappUpdate(best_product, qty, parsed_status)
