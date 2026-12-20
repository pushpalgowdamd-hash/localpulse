"""Lightweight API-based LLM parser and vendor hint generator.

Fallback chain for WhatsApp & open-ended product parsing:
  1. gemini-3.5-flash-lite (google-genai Interactions API, thinking_level='minimal')
  2. openrouter/free (OpenAI-compatible JSON endpoint)
  3. Local RapidFuzz + regex + multilingual synonym parser (always available)

Important API rules honored:
  - Uses client.interactions.create(...)
  - Does NOT pass deprecated temperature, top_p, or top_k
  - Does NOT prefill a trailing model turn
  - Enforces strict ~4s request timeout + in-memory TTL cache
"""

from __future__ import annotations

import hashlib
import json
import logging
import threading
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from dataclasses import dataclass
from typing import Iterable, Literal, Optional

import httpx
from pydantic import BaseModel, Field
from rapidfuzz import fuzz

from app.config import settings
from app.ml.search_engine import normalize_text
from app.services.whatsapp_parser import parse_whatsapp_message

logger = logging.getLogger(__name__)

StockStatusLiteral = Literal["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"]


class ParsedStockUpdateSchema(BaseModel):
    product_name: str = Field(
        description="Normalized English product name extracted from the message (e.g. 'milk', 'curd', 'Amul butter', 'tomato')."
    )
    brand: Optional[str] = Field(
        default=None,
        description="Brand name if mentioned (e.g. 'Nandini', 'Amul', 'Aashirvaad'), else null.",
    )
    quantity: Optional[int] = Field(
        default=None,
        description="Numeric stock count if mentioned (e.g. 2 for '2 packets left', 0 for 'finished'), else null.",
    )
    status: Optional[StockStatusLiteral] = Field(
        default=None,
        description="IN_STOCK (qty > 3 or in/restocked/fresh), LOW_STOCK (1 <= qty <= 3 or low/few), OUT_OF_STOCK (qty == 0 or out/khali/finished).",
    )
    matched_catalog_name: Optional[str] = Field(
        default=None,
        description="Exact name of the best matching item from the provided catalog list, or null if it is a new/unlisted item.",
    )


class VendorHintSchema(BaseModel):
    hint: str = Field(
        description="One concise, actionable plain-English sentence (under 24 words) for the shopkeeper based on unmet demand and stock-outs."
    )


@dataclass
class SmartParsedUpdate:
    matched_product: Optional[object]
    parsed_product_text: Optional[str]
    parsed_brand: Optional[str]
    parsed_quantity: Optional[int]
    parsed_status: Optional[str]
    parser_source: str  # "gemini-3.5-flash-lite" | "openrouter/free" | "rapidfuzz"


_CACHE_TTL_SECONDS = 300
_cache_lock = threading.Lock()
_parse_cache: dict[str, tuple[float, ParsedStockUpdateSchema, str]] = {}
_executor = ThreadPoolExecutor(max_workers=2)

PARSER_SYSTEM_INSTRUCTION = (
    "You are a fast multilingual inventory update parser for neighborhood shops in India. "
    "Understand English, Kannada/Kanglish (haalu=milk, mosaru=curd, motte=eggs, akki=rice, "
    "sakkare=sugar, hittu=flour, khali=out), and Hindi/Hinglish (doodh=milk, dahi=curd, "
    "anda=eggs, chawal=rice, khatam=out, bacha=left). Extract product_name, optional brand, "
    "numeric quantity if present (ignore pack sizes like 500ml/250g/5kg as stock counts), "
    "and status (IN_STOCK, LOW_STOCK, OUT_OF_STOCK). Quantity rules: 0 -> OUT_OF_STOCK, "
    "1-3 -> LOW_STOCK, >3 -> IN_STOCK. Return ONLY valid JSON matching the schema."
)


def _match_catalog_product(
    candidate_name: Optional[str],
    exact_hint: Optional[str],
    products: list,
) -> Optional[object]:
    if not products:
        return None
    if exact_hint:
        eh_lower = exact_hint.strip().lower()
        for prod in products:
            if prod.name.strip().lower() == eh_lower:
                return prod
    target = normalize_text(candidate_name or exact_hint or "")
    if not target:
        return None
    best = None
    best_score = 0.0
    for prod in products:
        p_norm = prod.normalized_name or normalize_text(prod.name)
        score = max(
            float(fuzz.token_set_ratio(target, p_norm)),
            float(fuzz.partial_ratio(target, p_norm)),
        )
        if score > best_score:
            best_score = score
            best = prod
    return best if best_score >= 62.0 else None


def _derive_status(status: Optional[str], qty: Optional[int]) -> Optional[str]:
    if status in ("IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"):
        return status
    if qty is not None:
        if qty <= 0:
            return "OUT_OF_STOCK"
        if qty <= 3:
            return "LOW_STOCK"
        return "IN_STOCK"
    return None


def _call_gemini_structured(
    prompt: str,
    system_instruction: str,
    schema_cls: type[BaseModel],
    timeout_s: float,
):
    from google import genai  # lightweight SDK import

    client = genai.Client(api_key=settings.GEMINI_API_KEY)

    def _invoke():
        return client.interactions.create(
            model=settings.GEMINI_PARSER_MODEL,
            input=prompt,
            system_instruction=system_instruction,
            generation_config={"thinking_level": "minimal"},
            response_format={
                "type": "text",
                "mime_type": "application/json",
                "schema": schema_cls.model_json_schema(),
            },
        )

    fut = _executor.submit(_invoke)
    interaction = fut.result(timeout=timeout_s)
    text_out = getattr(interaction, "output_text", None)
    if not text_out:
        outputs = getattr(interaction, "outputs", None) or []
        for item in outputs:
            t = getattr(item, "text", None)
            if t:
                text_out = t
                break
    if not text_out:
        raise ValueError("Empty response from Gemini Interactions API")
    return schema_cls.model_validate_json(text_out)


def _call_openrouter_structured(
    prompt: str,
    system_instruction: str,
    schema_cls: type[BaseModel],
    timeout_s: float,
):
    headers = {
        "Authorization": f"Bearer {settings.OPENROUTER_API_KEY}",
        "Content-Type": "application/json",
    }
    payload = {
        "model": "openrouter/free",
        "messages": [
            {"role": "system", "content": system_instruction + " Return ONLY valid JSON."},
            {"role": "user", "content": prompt},
        ],
        "response_format": {"type": "json_object"},
    }
    with httpx.Client(timeout=timeout_s) as client:
        resp = client.post(
            "https://openrouter.ai/api/v1/chat/completions",
            headers=headers,
            json=payload,
        )
        resp.raise_for_status()
        data = resp.json()
    content = data["choices"][0]["message"]["content"].strip()
    if content.startswith("```"):
        content = content.strip("`").removeprefix("json").strip()
    return schema_cls.model_validate(json.loads(content))


def parse_update_with_llm(message: str, products: Iterable) -> SmartParsedUpdate:
    product_list = list(products)
    raw = (message or "").strip()
    if not raw or not product_list:
        return SmartParsedUpdate(None, None, None, None, None, "rapidfuzz")

    catalog_names = [p.name for p in product_list[:40]]
    cache_key = hashlib.sha256(
        (raw.lower() + "|" + ",".join(sorted(catalog_names))).encode("utf-8")
    ).hexdigest()

    now = time.monotonic()
    with _cache_lock:
        cached = _parse_cache.get(cache_key)
        if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
            parsed_obj, source = cached[1], cached[2]
            matched = _match_catalog_product(
                parsed_obj.product_name, parsed_obj.matched_catalog_name, product_list
            )
            return SmartParsedUpdate(
                matched_product=matched,
                parsed_product_text=parsed_obj.product_name,
                parsed_brand=parsed_obj.brand,
                parsed_quantity=parsed_obj.quantity,
                parsed_status=_derive_status(parsed_obj.status, parsed_obj.quantity),
                parser_source=source,
            )

    prompt = (
        f"Shop catalog items: {json.dumps(catalog_names)}\n"
        f"Message: {raw}"
    )

    timeout_s = max(1.5, float(settings.LLM_TIMEOUT_SECONDS))
    parsed_obj: Optional[ParsedStockUpdateSchema] = None
    source = "rapidfuzz"

    if settings.GEMINI_API_KEY:
        try:
            parsed_obj = _call_gemini_structured(
                prompt=prompt,
                system_instruction=PARSER_SYSTEM_INSTRUCTION,
                schema_cls=ParsedStockUpdateSchema,
                timeout_s=timeout_s,
            )
            source = settings.GEMINI_PARSER_MODEL
        except (FuturesTimeoutError, Exception) as exc:
            logger.warning("Gemini parser fallback triggered: %s", exc)

    if parsed_obj is None and settings.OPENROUTER_API_KEY:
        try:
            parsed_obj = _call_openrouter_structured(
                prompt=prompt,
                system_instruction=PARSER_SYSTEM_INSTRUCTION,
                schema_cls=ParsedStockUpdateSchema,
                timeout_s=timeout_s,
            )
            source = "openrouter/free"
        except Exception as exc:
            logger.warning("OpenRouter parser fallback triggered: %s", exc)

    if parsed_obj is not None:
        with _cache_lock:
            if len(_parse_cache) > 512:
                _parse_cache.clear()
            _parse_cache[cache_key] = (now, parsed_obj, source)
        matched = _match_catalog_product(
            parsed_obj.product_name, parsed_obj.matched_catalog_name, product_list
        )
        return SmartParsedUpdate(
            matched_product=matched,
            parsed_product_text=parsed_obj.product_name,
            parsed_brand=parsed_obj.brand,
            parsed_quantity=parsed_obj.quantity,
            parsed_status=_derive_status(parsed_obj.status, parsed_obj.quantity),
            parser_source=source,
        )

    # Always-available local RapidFuzz fallback
    rf = parse_whatsapp_message(raw, product_list)
    return SmartParsedUpdate(
        matched_product=rf.matched_product,
        parsed_product_text=rf.matched_product.name if rf.matched_product else None,
        parsed_brand=None,
        parsed_quantity=rf.parsed_quantity,
        parsed_status=rf.parsed_status,
        parser_source="rapidfuzz",
    )


def _deterministic_hint(
    shop_name: str,
    clusters: list[dict],
    stock_outs: list[dict],
    top_searches: list[dict],
) -> str:
    if stock_outs:
        top_out = stock_outs[0]
        return (
            f"Restock {top_out['product_name']} first — "
            f"{top_out['estimated_missed_searches']} nearby searches looked for it while unavailable."
        )
    if clusters:
        top_c = clusters[0]
        return (
            f"Nearby shoppers searched '{top_c['cluster_label']}' {top_c['search_count']} times "
            f"with zero local matches; consider stocking it."
        )
    if top_searches:
        return (
            f"Keep '{top_searches[0]['term']}' confirmed daily — it is your top searched "
            f"item within 3 km right now."
        )
    return (
        f"Confirm stock at {shop_name} each morning to keep your reliability score high "
        f"as local search volume builds."
    )


def get_cached_vendor_hint(
    db,
    shop_id: str,
    shop_name: str,
    clusters: list[dict],
    stock_outs: list[dict],
    top_searches: list[dict],
) -> tuple[str, str]:
    """Return (hint_text, source) cached in PostgreSQL keyed by analytics fingerprint."""
    from app.models import VendorHintCache

    payload_sig = {
        "clusters": [(c["cluster_label"], c["search_count"]) for c in clusters[:3]],
        "stock_outs": [(s["product_name"], s["estimated_missed_searches"]) for s in stock_outs[:3]],
        "top": [(t["term"], t["count"]) for t in top_searches[:3]],
    }
    fingerprint = hashlib.sha256(
        json.dumps(payload_sig, sort_keys=True).encode("utf-8")
    ).hexdigest()

    existing = (
        db.query(VendorHintCache)
        .filter(VendorHintCache.shop_id == shop_id)
        .first()
    )
    if existing and existing.fingerprint == fingerprint:
        return existing.hint_text, existing.source

    hint_text = _deterministic_hint(shop_name, clusters, stock_outs, top_searches)
    source = "deterministic"

    if settings.GEMINI_API_KEY and (clusters or stock_outs or top_searches):
        try:
            prompt = (
                f"Shop: {shop_name}\n"
                f"Unmet demand clusters (3km): {json.dumps(payload_sig['clusters'])}\n"
                f"Stock-out impact: {json.dumps(payload_sig['stock_outs'])}\n"
                f"Top local searches: {json.dumps(payload_sig['top'])}\n"
                "Write one practical, concise plain-English action hint under 24 words."
            )
            res = _call_gemini_structured(
                prompt=prompt,
                system_instruction=(
                    "You are a concise retail advisor for independent local shops. "
                    "No hype, no emojis, no buzzwords. Output plain JSON."
                ),
                schema_cls=VendorHintSchema,
                timeout_s=max(2.0, float(settings.LLM_TIMEOUT_SECONDS)),
            )
            if res.hint.strip():
                hint_text = res.hint.strip()
                source = settings.GEMINI_PARSER_MODEL
        except Exception as exc:
            logger.warning("Vendor hint Gemini fallback triggered: %s", exc)

    try:
        if existing:
            existing.fingerprint = fingerprint
            existing.hint_text = hint_text
            existing.source = source
        else:
            db.add(
                VendorHintCache(
                    shop_id=shop_id,
                    fingerprint=fingerprint,
                    hint_text=hint_text,
                    source=source,
                )
            )
        db.commit()
    except Exception:
        db.rollback()

    return hint_text, source
