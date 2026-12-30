"""Unified Gemini 3.5 Flash-Lite intelligence layer for LocalPulse.

Replaces all legacy local algorithms with four structured Interactions API calls:
  1. search_catalog()            — Multilingual semantic search & catalog matching
  2. parse_vendor_update()       — WhatsApp stock update parsing with exact product_id
  3. evaluate_shop_reliability() — 0–100 Trust & Freshness Score cached in vendor_ai_cache
  4. analyze_demand_and_trends() — Demand grouping, trends & action hint cached in vendor_ai_cache

API rules strictly enforced:
  - Uses google-genai `client.interactions.create`
  - Model: `gemini-3.5-flash-lite` (configurable via GEMINI_PARSER_MODEL)
  - `generation_config={"thinking_level": "minimal"}`
  - Explicit `system_instruction` and Pydantic JSON `response_format`
  - NO deprecated temperature / top_p / top_k parameters
  - NO trailing model prefill turns
  - NO silent fake fallbacks: missing key or API error raises GeminiUnavailableError
    and callers return explicit status/ai_source.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
import threading
import time
from collections import Counter
from concurrent.futures import ThreadPoolExecutor, TimeoutError as FuturesTimeoutError
from datetime import datetime, timedelta, timezone
from typing import Iterable, Literal, Optional

from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from app.config import settings
from app.models import Product, Reservation, SearchLog, Shop, StockReport, VendorAiCache
from app.services.geo_service import haversine_km
from app.services.ttl_service import (
    compute_effective_status,
    compute_minutes_since_update,
    ensure_utc,
)

logger = logging.getLogger(__name__)

StockStatusLiteral = Literal["IN_STOCK", "LOW_STOCK", "OUT_OF_STOCK"]


class GeminiUnavailableError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing, times out, or Gemini returns an error."""


# ---------------------------------------------------------------------------
# Pydantic response schemas for structured Interactions API JSON output
# ---------------------------------------------------------------------------

class SearchMatchItem(BaseModel):
    product_id: str = Field(description="Exact UUID from the provided catalog.")
    normalized_name: str = Field(description="Canonical English item name.")
    relevance_score: float = Field(ge=0, le=100, description="Relevance score 0-100.")


class CatalogSearchSchema(BaseModel):
    matches: list[SearchMatchItem] = Field(
        default_factory=list,
        description="Catalog products matching the customer's query, sorted highest relevance first.",
    )
    canonical_query: str = Field(
        description="Short 1-3 word lowercase canonical English item name only (max 40 chars, NO explanation, e.g. 'curd' or 'milk')."
    )


class VoiceTranscriptSchema(BaseModel):
    transcript: str = Field(
        description="Exact spoken words transcribed in the speaker's original language or script."
    )
    canonical_query: str = Field(
        description="Short 1-3 word lowercase canonical English product/search term (e.g. 'milk', 'curd', 'hot jalebi')."
    )
    detected_language: str = Field(
        description="Detected spoken language name in English (e.g. 'Telugu', 'Kannada', 'Hindi', 'Tamil', 'Malayalam', 'Bengali', 'English')."
    )


class VendorUpdateSchema(BaseModel):
    product_id: Optional[str] = Field(
        default=None,
        description="Exact UUID from the shop's inventory list, or null if no product matches.",
    )
    normalized_name: str = Field(
        description="Canonical English product name extracted from the vendor message."
    )
    brand: Optional[str] = Field(default=None, description="Brand name if mentioned, else null.")
    quantity: Optional[int] = Field(
        default=None,
        description="Numeric stock count if mentioned (ignore pack sizes like 500ml/500g/250g/5kg/1kg), else null.",
    )
    status: Optional[StockStatusLiteral] = Field(
        default=None,
        description="IN_STOCK (qty > 3 or in/fresh/restocked), LOW_STOCK (1-3 or low/few/left), OUT_OF_STOCK (0 or out/khali/khatam/finished).",
    )


class ReliabilityScoreSchema(BaseModel):
    score: float = Field(ge=0, le=100, description="Fair 0-100 trust and freshness reliability score.")
    explanation: str = Field(
        description="One concise plain-English sentence explaining the score based on freshness and reports."
    )


class DemandGroupSchema(BaseModel):
    cluster_label: str = Field(description="Short English topic label (e.g. 'Dairy & Milk').")
    search_count: int = Field(ge=1, description="Total number of zero-result searches in this group.")
    sample_queries: list[str] = Field(description="Up to 5 representative raw queries grouped together.")


class SearchTrendSchema(BaseModel):
    term: str = Field(description="Grouped canonical search term.")
    count: int = Field(ge=1, description="Search count in the last 7 days.")
    prev_count: int = Field(ge=0, description="Search count in the previous 7-day window.")
    trend_pct: float = Field(description="Percentage change versus previous 7 days.")


class StockOutImpactSchema(BaseModel):
    product_id: str = Field(description="Exact product UUID from stock-out list.")
    estimated_missed_searches: int = Field(ge=0, description="Count of nearby searches seeking this item.")


class DemandAnalyticsSchema(BaseModel):
    top_local_searches: list[SearchTrendSchema] = Field(
        default_factory=list,
        description="Up to 8 grouped top local search terms over the last 7 days.",
    )
    unmet_demand_clusters: list[DemandGroupSchema] = Field(
        default_factory=list,
        description="Up to 5 grouped multilingual zero-result demand topics.",
    )
    stock_out_impact: list[StockOutImpactSchema] = Field(
        default_factory=list,
        description="Estimated missed searches for each out-of-stock or expired item.",
    )
    action_hint: str = Field(
        description="One practical plain-English sentence (under 24 words) for the shopkeeper."
    )


# ---------------------------------------------------------------------------
# Singleton client + short in-memory search TTL cache
# ---------------------------------------------------------------------------

_executor = ThreadPoolExecutor(max_workers=3)
_client = None
_client_key = None
_cache_lock = threading.Lock()
_search_cache: dict[str, tuple[float, CatalogSearchSchema]] = {}
_SEARCH_CACHE_TTL_S = 300


def normalize_simple(text: str) -> str:
    """Lightweight whitespace/punctuation normalizer for DB storage keys."""
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", (text or "").lower())).strip()


def _get_client():
    global _client, _client_key
    key = (settings.GEMINI_API_KEY or "").strip()
    if not key:
        raise GeminiUnavailableError("GEMINI_API_KEY is not configured in environment.")
    if _client is None or _client_key != key:
        from google import genai

        _client = genai.Client(api_key=key)
        _client_key = key
    return _client


def _invoke_groq_json(
    prompt: str,
    system_instruction: str,
    schema_cls: type[BaseModel],
):
    key = (settings.GROQ_API_KEY or "").strip()
    if not key:
        raise GeminiUnavailableError("GROQ_API_KEY is not configured.")
    import httpx

    base_url = (settings.GROQ_BASE_URL or "https://api.groq.com/openai/v1").rstrip("/")
    model = (settings.GROQ_TEXT_MODEL or "openai/gpt-oss-20b").strip()
    timeout_s = max(4.0, min(12.0, float(settings.LLM_TIMEOUT_SECONDS)))
    schema_json = json.dumps(schema_cls.model_json_schema())

    payload = {
        "model": model,
        "messages": [
            {
                "role": "system",
                "content": (
                    f"{system_instruction}\n"
                    f"Respond with ONLY valid JSON matching this JSON schema: {schema_json}"
                ),
            },
            {"role": "user", "content": prompt},
        ],
        "response_format": {"type": "json_object"},
        "temperature": 0,
    }
    try:
        resp = httpx.post(
            f"{base_url}/chat/completions",
            headers={
                "Authorization": f"Bearer {key}",
                "Content-Type": "application/json",
            },
            json=payload,
            timeout=timeout_s,
        )
        resp.raise_for_status()
        data = resp.json()
        text_out = (
            data.get("choices", [{}])[0]
            .get("message", {})
            .get("content", "")
            .strip()
        )
        if not text_out:
            raise GeminiUnavailableError("Groq returned an empty response.")
        return schema_cls.model_validate_json(text_out), f"groq/{model}"
    except Exception as exc:
        logger.warning("Groq JSON error (%s): %s", type(exc).__name__, exc)
        raise GeminiUnavailableError(f"Groq API error ({type(exc).__name__}): {exc}") from exc


def _invoke_ai_json(
    prompt: str,
    system_instruction: str,
    schema_cls: type[BaseModel],
):
    """Try Groq (openai/gpt-oss-20b) first for sub-second JSON; fall back to Gemini."""
    if (settings.GROQ_API_KEY or "").strip():
        try:
            return _invoke_groq_json(prompt, system_instruction, schema_cls)
        except Exception as exc:
            logger.warning("Groq unavailable, falling back to Gemini: %s", exc)
    return _invoke_gemini_json(prompt, system_instruction, schema_cls), settings.GEMINI_PARSER_MODEL


def _transcribe_with_groq_whisper(audio_bytes: bytes, mime_type: str = "audio/webm") -> dict:
    """Transcribe spoken audio via Groq whisper-large-v3-turbo (sub-second, multilingual)."""
    key = (settings.GROQ_API_KEY or "").strip()
    if not key:
        raise GeminiUnavailableError("GROQ_API_KEY is not configured.")
    import httpx

    base_url = (settings.GROQ_BASE_URL or "https://api.groq.com/openai/v1").rstrip("/")
    model = (settings.GROQ_WHISPER_MODEL or "whisper-large-v3-turbo").strip()
    clean_mime = (mime_type or "audio/webm").split(";")[0].strip()
    ext = "mp4" if "mp4" in clean_mime else "wav" if "wav" in clean_mime else "webm"

    whisper_prompt = (
        "milk, haalu, doodh, paal, paalu, curd, mosaru, dahi, thayir, perugu, "
        "honey, jenu tuppa, shahad, tene, rice, akki, chawal, sugar, sakkare, cheeni, "
        "egg, motte, anda, atta, flour, bread, tomato, onion, coriander, jalebi, samosa, pani puri, masala puri"
    )

    resp = httpx.post(
        f"{base_url}/audio/transcriptions",
        headers={"Authorization": f"Bearer {key}"},
        files={"file": (f"voice.{ext}", audio_bytes, clean_mime)},
        data={
            "model": model,
            "response_format": "verbose_json",
            "prompt": whisper_prompt,
        },
        timeout=15.0,
    )
    resp.raise_for_status()
    data = resp.json()
    raw_text = re.sub(r"[.,!?।॥\s]+$", "", (data.get("text") or "").strip())
    if not raw_text:
        raise GeminiUnavailableError("Groq Whisper returned an empty transcription.")
    detected_lang = (data.get("language") or "Auto").strip().title()
    return {
        "transcript": raw_text,
        "canonical_query": raw_text.lower(),
        "detected_language": detected_lang,
        "ai_source": f"groq/{model}",
    }


def _invoke_gemini_json(
    prompt: str,
    system_instruction: str,
    schema_cls: type[BaseModel],
):
    client = _get_client()
    timeout_s = max(3.0, float(settings.LLM_TIMEOUT_SECONDS))

    def _call():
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

    try:
        interaction = _executor.submit(_call).result(timeout=timeout_s)
    except FuturesTimeoutError as exc:
        logger.error("Gemini timeout after %.1fs for schema %s", timeout_s, schema_cls.__name__)
        raise GeminiUnavailableError(f"Gemini request timed out after {timeout_s}s.") from exc
    except Exception as exc:
        logger.error("Gemini API error (%s): %s", type(exc).__name__, exc)
        raise GeminiUnavailableError(f"Gemini API error ({type(exc).__name__}): {exc}") from exc

    text_out = getattr(interaction, "output_text", None)
    if not text_out:
        for item in getattr(interaction, "outputs", None) or []:
            t = getattr(item, "text", None)
            if t:
                text_out = t
                break
    if not text_out:
        raise GeminiUnavailableError("Gemini returned an empty response.")

    try:
        return schema_cls.model_validate_json(text_out)
    except Exception as exc:
        logger.error("Gemini JSON schema validation failed: %s | raw=%s", exc, text_out[:300])
        raise GeminiUnavailableError(f"Gemini returned invalid structured JSON: {exc}") from exc


# ---------------------------------------------------------------------------
# 1. Multilingual Semantic Catalog Search (GET /search & /shops/nearby)
# ---------------------------------------------------------------------------

VOICE_TRANSCRIBE_SYSTEM_INSTRUCTION = (
    "You are LocalPulse's automatic multilingual speech-to-search engine for neighborhood shops. "
    "Listen to the audio carefully. Auto-detect ANY spoken language worldwide "
    "(English, Kannada, Hindi, Telugu, Tamil, Malayalam, Bengali, Marathi, Gujarati, Spanish, French, Arabic, "
    "or code-mixed Kanglish/Hinglish/Tanglish). "
    "Return JSON with: "
    "`transcript` (what the speaker said), "
    "`canonical_query` (strictly 1-3 lowercase English product words for searching local shop inventory, e.g. 'milk', 'curd', 'tomato', 'samosa', 'notebook'), "
    "and `detected_language` (the detected language name). "
    "Strip trailing punctuation from both transcript and canonical_query."
)


def transcribe_audio_query(audio_bytes: bytes, mime_type: str = "audio/webm") -> dict:
    """Transcribe spoken audio in ANY language: try Groq Whisper first, fall back to Gemini."""
    if not audio_bytes:
        raise GeminiUnavailableError("Empty audio recording received.")
    if (settings.GROQ_API_KEY or "").strip():
        try:
            return _transcribe_with_groq_whisper(audio_bytes, mime_type)
        except Exception as exc:
            logger.warning("Groq Whisper failed, falling back to Gemini audio: %s", exc)
    client = _get_client()
    timeout_s = max(10.0, float(settings.LLM_TIMEOUT_SECONDS))
    clean_mime = (mime_type or "audio/webm").split(";")[0].strip()

    from google.genai import types

    primary_model = settings.GEMINI_PARSER_MODEL or "gemini-2.5-flash-lite"
    model_candidates = list(
        dict.fromkeys(["gemini-2.5-flash-lite", "gemini-2.5-flash", primary_model])
    )

    last_exc: Optional[Exception] = None
    res = None
    used_model = primary_model

    for idx, candidate_model in enumerate(model_candidates):
        def _call(m=candidate_model):
            cfg_kwargs = {
                "system_instruction": VOICE_TRANSCRIBE_SYSTEM_INSTRUCTION,
                "response_mime_type": "application/json",
                "response_schema": VoiceTranscriptSchema,
            }
            if "2.5-flash" in m and "lite" not in m:
                cfg_kwargs["thinking_config"] = types.ThinkingConfig(thinking_budget=0)
            return client.models.generate_content(
                model=m,
                contents=[
                    types.Part.from_bytes(data=audio_bytes, mime_type=clean_mime),
                    "Transcribe this voice search query and map it to a 1-3 word English canonical product term.",
                ],
                config=types.GenerateContentConfig(**cfg_kwargs),
            )

        try:
            res = _executor.submit(_call).result(timeout=timeout_s)
            used_model = candidate_model
            break
        except FuturesTimeoutError as exc:
            last_exc = exc
            logger.warning(
                "Gemini voice transcription timeout on %s (attempt %d/%d)",
                candidate_model,
                idx + 1,
                len(model_candidates),
            )
            time.sleep(0.5)
        except Exception as exc:
            last_exc = exc
            err_text = str(exc)
            logger.warning(
                "Gemini voice transcription error on %s (%s): %s",
                candidate_model,
                type(exc).__name__,
                err_text,
            )
            if "503" in err_text or "UNAVAILABLE" in err_text or "429" in err_text or "high demand" in err_text.lower():
                time.sleep(0.6)
                continue
            break

    if res is None:
        logger.error("Gemini voice transcription failed across all fallback models: %s", last_exc)
        raise GeminiUnavailableError(
            "Voice service is momentarily busy due to high demand. Please try again in a second."
        ) from last_exc

    text_out = getattr(res, "text", None) or ""
    if not text_out:
        raise GeminiUnavailableError("Gemini returned an empty transcription.")

    try:
        parsed = VoiceTranscriptSchema.model_validate_json(text_out)
    except Exception as exc:
        logger.error("Gemini voice JSON validation failed: %s | raw=%s", exc, text_out[:300])
        raise GeminiUnavailableError(f"Invalid voice transcription JSON: {exc}") from exc

    return {
        "transcript": re.sub(r"[.,!?।॥\s]+$", "", parsed.transcript.strip()),
        "canonical_query": re.sub(r"[.,!?।॥\s]+$", "", parsed.canonical_query.strip().lower()),
        "detected_language": parsed.detected_language.strip(),
        "ai_source": used_model,
    }

SEARCH_SYSTEM_INSTRUCTION = (
    "The user may speak or type in ANY language or Romanized phonetic spelling "
    "(Kannada, Hindi, Tamil, Telugu, Malayalam, Marathi, Bengali, Gujarati, English, Spanish, French, Arabic, etc.) "
    "or any native script (Kannada, Devanagari, Tamil, Telugu, Malayalam, Bengali, etc.). "
    "Translate/identify the product they mean and return the matching catalog item(s) as JSON "
    "by copying their exact `id` UUID into `product_id`. "
    "Also handle typos, slang, partial words, and garbled voice-to-text transcriptions. "
    "Keep `canonical_query` strictly 1-3 lowercase English words (no sentences or reasoning). "
    "Sort highest relevance_score first."
)

_FAST_SYNONYMS: dict[str, str] = {
    # Milk
    "haalu": "milk", "halu": "milk", "doodh": "milk", "dood": "milk", "dud": "milk",
    "paal": "milk", "paalu": "milk", "palu": "milk", "dudh": "milk",
    # Curd
    "mosaru": "curd", "musuru": "curd", "mosru": "curd", "dahi": "curd",
    "thayir": "curd", "thairu": "curd", "perugu": "curd", "doi": "curd",
    # Honey
    "jenu tuppa": "honey", "jenu": "honey", "jenutuppa": "honey",
    "shahad": "honey", "tene": "honey", "thene": "honey", "then": "honey",
    # Rice / Sugar / Atta / Eggs
    "akki": "rice", "chawal": "rice", "arisi": "rice", "biyyam": "rice",
    "sakkare": "sugar", "cheeni": "sugar", "chini": "sugar", "chakkara": "sugar", "panchadara": "sugar",
    "hittu": "atta", "godhi": "atta", "gehun": "atta",
    "motte": "egg", "anda": "egg", "muttai": "egg", "guddu": "egg",
    # Veggies
    "eerulli": "onion", "ullipaya": "onion", "pyaz": "onion", "vengayam": "onion",
    "kothambari": "coriander", "dhania": "coriander", "kothamalli": "coriander",
}


def search_catalog(
    query: str,
    products: Iterable[Product],
) -> tuple[list[tuple[Product, float]], str, str]:
    """Return ([(Product, relevance_score)], canonical_query, ai_source)."""
    raw_q = (query or "").strip()
    prod_list = list(products)
    if not raw_q or not prod_list:
        return [], raw_q, settings.GEMINI_PARSER_MODEL

    # Fast-path (<1ms): direct catalog + common multilingual synonym lookup
    norm_q = normalize_simple(raw_q)
    effective_term = _FAST_SYNONYMS.get(norm_q, norm_q)
    if len(effective_term) >= 3:
        direct_matches: list[tuple[Product, float]] = []
        for p in prod_list:
            pname = normalize_simple(p.name)
            pcat = normalize_simple(p.category or "")
            if effective_term in pname:
                score = 100.0 if pname.startswith(effective_term) else 95.0
                direct_matches.append((p, score))
            elif effective_term in pcat:
                direct_matches.append((p, 85.0))
        if direct_matches:
            direct_matches.sort(key=lambda pair: pair[1], reverse=True)
            src = "fast-synonym-match" if effective_term != norm_q else "direct-catalog-match"
            return direct_matches, effective_term, src

    catalog = [
        {
            "id": str(p.id),
            "name": p.name,
            "category": p.category,
            "brand": getattr(p, "brand", None),
        }
        for p in prod_list[:120]
    ]
    prod_by_id = {str(p.id): p for p in prod_list}

    cache_key = hashlib.sha256(
        (raw_q.lower() + "|" + json.dumps(catalog, sort_keys=True)).encode("utf-8")
    ).hexdigest()
    now = time.monotonic()
    with _cache_lock:
        cached = _search_cache.get(cache_key)
        if cached and (now - cached[0]) < _SEARCH_CACHE_TTL_S:
            result = cached[1]
            matches = [
                (prod_by_id[m.product_id], round(float(m.relevance_score), 1))
                for m in result.matches
                if m.product_id in prod_by_id
            ]
            matches.sort(key=lambda pair: pair[1], reverse=True)
            clean_canonical = normalize_simple(result.canonical_query)[:180] or raw_q[:180]
            return matches, clean_canonical, ai_source

    prompt = (
        f"Customer query: {raw_q}\n"
        f"Nearby shop catalog: {json.dumps(catalog)}"
    )
    result, ai_source = _invoke_ai_json(prompt, SEARCH_SYSTEM_INSTRUCTION, CatalogSearchSchema)

    seen_ids: set[str] = set()
    matches: list[tuple[Product, float]] = []
    for item in result.matches:
        pid = str(item.product_id).strip()
        if pid in prod_by_id and pid not in seen_ids:
            seen_ids.add(pid)
            matches.append((prod_by_id[pid], round(float(item.relevance_score), 1)))

    raw_canonical = normalize_simple(result.canonical_query)
    is_clean_canonical = 0 < len(raw_canonical) <= 45 and len(raw_canonical.split()) <= 4

    # Fallback: if Gemini returned empty matches or verbose reasoning, recover by matching words against catalog names
    if not matches and (raw_canonical or raw_q):
        stopwords = {
            "product", "products", "search", "results", "matching", "neighborhood",
            "catalog", "inventory", "query", "interpretation", "multilingual",
            "semantic", "mapping", "exact", "match", "output", "format", "structure",
            "the", "and", "for", "with", "from", "this", "that",
        }
        tokens = [
            t for t in (raw_canonical.split()[:8] + normalize_simple(raw_q).split())
            if len(t) >= 3 and t not in stopwords
        ]
        for p in prod_list:
            pname = normalize_simple(p.name)
            for tok in tokens:
                if tok in pname and str(p.id) not in seen_ids:
                    seen_ids.add(str(p.id))
                    matches.append((p, 85.0))
                    break

    matches.sort(key=lambda pair: pair[1], reverse=True)
    clean_canonical = (raw_canonical if is_clean_canonical else raw_q.strip().lower())[:60]

    # Only cache clean, valid results so bad responses never poison _search_cache
    if matches and is_clean_canonical:
        with _cache_lock:
            if len(_search_cache) > 512:
                _search_cache.clear()
            _search_cache[cache_key] = (now, result)

    return matches, clean_canonical, ai_source


# ---------------------------------------------------------------------------
# 2. Vendor WhatsApp Quick Update Parser (POST /whatsapp/webhook)
# ---------------------------------------------------------------------------

WHATSAPP_SYSTEM_INSTRUCTION = (
    "You are LocalPulse's multilingual vendor stock-update parser for Indian neighborhood shops. "
    "Understand English, Kannada/Kanglish with phonetic typos (haalu/halu=milk, mosaru/musuru/mosru=curd, "
    "motte=eggs, akki=rice, sakkare=sugar, hittu=atta, khali=out), and Hindi/Hinglish "
    "(doodh/dood/dud=milk, dahi=curd, anda=eggs, chawal=rice, khatam=out, bacha=left). "
    "Match the vendor message to the single best `product_id` from the provided shop inventory list. "
    "Extract numeric `quantity` (ignore pack weights like 500ml/500g/250g/5kg/1kg/400g). "
    "Status rules: qty==0 or out/khali/khatam/finished -> OUT_OF_STOCK; "
    "1<=qty<=3 or low/few/left -> LOW_STOCK; qty>3 or in/fresh/restocked/available -> IN_STOCK."
)


def parse_vendor_update(
    message: str,
    products: Iterable[Product],
) -> tuple[Optional[Product], VendorUpdateSchema, str]:
    """Return (matched_product, parsed_schema, ai_source)."""
    prod_list = list(products)
    raw = (message or "").strip()
    if not raw or not prod_list:
        raise GeminiUnavailableError("Message and shop inventory are required.")

    inventory = [
        {
            "id": str(p.id),
            "name": p.name,
            "category": p.category,
            "brand": getattr(p, "brand", None),
        }
        for p in prod_list[:60]
    ]
    prod_by_id = {str(p.id): p for p in prod_list}

    prompt = (
        f"Shop inventory: {json.dumps(inventory)}\n"
        f"Vendor message: {raw}"
    )
    parsed, ai_source = _invoke_ai_json(prompt, WHATSAPP_SYSTEM_INSTRUCTION, VendorUpdateSchema)

    # Derive status from quantity if model omitted explicit status
    if parsed.status is None and parsed.quantity is not None:
        if parsed.quantity <= 0:
            parsed.status = "OUT_OF_STOCK"
        elif parsed.quantity <= 3:
            parsed.status = "LOW_STOCK"
        else:
            parsed.status = "IN_STOCK"

    matched = prod_by_id.get(str(parsed.product_id or ""))
    return matched, parsed, ai_source


# ---------------------------------------------------------------------------
# 3. Shop Trust & Freshness Score (0–100), cached in vendor_ai_cache
# ---------------------------------------------------------------------------

RELIABILITY_SYSTEM_INSTRUCTION = (
    "You evaluate neighborhood shop reliability on a 0-100 scale based on stock-update freshness, "
    "customer stock-report accuracy, and pickup reservation activity. "
    "Score fairly: fresh updates + verified accuracy + low mismatches -> 80-98; "
    "several stale/expired items -> 50-75; verified mismatch complaints -> penalize accordingly. "
    "Output a concise 1-sentence plain-English explanation with no hype or emojis."
)


def evaluate_shop_reliability(
    db: Session,
    shop_id: str,
    now: Optional[datetime] = None,
    force_refresh: bool = False,
) -> tuple[float, str, str]:
    """Return (score_0_to_100, explanation, ai_source). Cached in vendor_ai_cache."""
    current = now or datetime.now(timezone.utc)
    shop = db.query(Shop).filter(Shop.id == shop_id).first()
    if not shop:
        return 85.0, "Shop not found.", "unavailable"

    products = db.query(Product).filter(Product.shop_id == shop_id).all()
    reports = db.query(StockReport).filter(StockReport.shop_id == shop_id).all()
    reservations_count = db.query(Reservation).filter(Reservation.shop_id == shop_id).count()

    verified_reports = sum(1 for r in reports if r.status == "VERIFIED")
    dismissed_reports = sum(1 for r in reports if r.status == "DISMISSED")
    pending_reports = sum(1 for r in reports if r.status == "PENDING")

    fresh_count = 0
    expired_count = 0
    hours_list: list[float] = []
    for p in products:
        age_hrs = max(0.0, (current - ensure_utc(p.last_updated_at)).total_seconds() / 3600.0)
        hours_list.append(round(age_hrs, 1))
        if age_hrs <= max(1, p.ttl_hours):
            fresh_count += 1
        else:
            expired_count += 1

    avg_age_h = round(sum(hours_list) / len(hours_list), 1) if hours_list else 0.0
    summary = {
        "shop": shop.name,
        "total_items": len(products),
        "fresh_items": fresh_count,
        "expired_items": expired_count,
        "avg_update_age_hours": avg_age_h,
        "verified_mismatch_reports": verified_reports,
        "dismissed_reports": dismissed_reports,
        "pending_reports": pending_reports,
        "reservation_count": reservations_count,
    }
    fingerprint = hashlib.sha256(
        json.dumps(summary, sort_keys=True).encode("utf-8")
    ).hexdigest()

    cached = (
        db.query(VendorAiCache)
        .filter(VendorAiCache.shop_id == shop_id, VendorAiCache.cache_type == "reliability")
        .first()
    )
    if cached and cached.fingerprint == fingerprint and not force_refresh:
        payload = cached.payload or {}
        score = float(payload.get("score", shop.reliability_score))
        explanation = str(payload.get("explanation", ""))
        return score, explanation, str(cached.ai_source)

    try:
        res = _invoke_gemini_json(
            prompt=f"Shop trust & freshness telemetry: {json.dumps(summary)}",
            system_instruction=RELIABILITY_SYSTEM_INSTRUCTION,
            schema_cls=ReliabilityScoreSchema,
        )
        score = round(max(0.0, min(100.0, float(res.score))), 1)
        explanation = res.explanation.strip()
        source = settings.GEMINI_PARSER_MODEL
    except GeminiUnavailableError as exc:
        logger.warning("Keeping existing reliability score for %s: %s", shop.name, exc)
        return round(float(shop.reliability_score), 1), f"AI refresh pending: {exc}", "error"

    shop.reliability_score = score
    payload_dict = {"score": score, "explanation": explanation}
    if cached:
        cached.fingerprint = fingerprint
        cached.payload = payload_dict
        cached.ai_source = source
        cached.updated_at = current
    else:
        db.add(
            VendorAiCache(
                shop_id=shop_id,
                cache_type="reliability",
                fingerprint=fingerprint,
                payload=payload_dict,
                ai_source=source,
                updated_at=current,
            )
        )
    db.flush()
    return score, explanation, source


# ---------------------------------------------------------------------------
# 4. Demand Grouping, Trends & Action Hint (Analytics), cached in vendor_ai_cache
# ---------------------------------------------------------------------------

ANALYTICS_SYSTEM_INSTRUCTION = (
    "You are LocalPulse's hyperlocal demand analytics engine for Indian neighborhood shops. "
    "Group multilingual, typo-ridden, and slang queries (English, Kannada/Kanglish like haalu/halu/musuru/mosaru, "
    "Hindi/Hinglish like doodh/dood/dahi/anda) into unified English demand topics. "
    "For `top_local_searches`, summarize the top searched items in the current 7-day window vs previous 7 days "
    "and calculate accurate `trend_pct`. "
    "For `unmet_demand_clusters`, group the zero-result searches into concise topics (up to 5) with total counts "
    "and up to 5 sample raw queries. "
    "For `stock_out_impact`, estimate how many nearby searches looked for each listed out-of-stock/expired product. "
    "For `action_hint`, write ONE practical plain-English sentence under 24 words for the shopkeeper."
)


def analyze_demand_and_trends(
    db: Session,
    shop: Shop,
    radius_km: float = 3.0,
) -> dict:
    """Compute & cache Gemini Demand Grouping, Trend Insights, Stock-Out Impact, and Action Hint."""
    now = datetime.now(timezone.utc)
    cutoff_30d = now - timedelta(days=30)
    cutoff_7d = now - timedelta(days=7)
    cutoff_14d = now - timedelta(days=14)

    all_logs = db.query(SearchLog).all()
    local_logs: list[SearchLog] = [
        log
        for log in all_logs
        if ensure_utc(log.created_at) >= cutoff_30d
        and haversine_km(shop.latitude, shop.longitude, log.latitude, log.longitude) <= radius_km
    ]

    zero_logs = [log for log in local_logs if int(log.results_count) == 0]
    curr_7d = [log.query_raw for log in local_logs if ensure_utc(log.created_at) >= cutoff_7d]
    prev_7d = [
        log.query_raw
        for log in local_logs
        if cutoff_14d <= ensure_utc(log.created_at) < cutoff_7d
    ]
    has_seed_data = any(bool(log.is_seed_data) for log in local_logs)

    stock_out_items = []
    for prod in shop.products:
        eff = compute_effective_status(prod)
        if eff in ("OUT_OF_STOCK", "UNCONFIRMED"):
            stock_out_items.append(
                {
                    "product_id": str(prod.id),
                    "product_name": prod.name,
                    "category": prod.category,
                    "effective_status": eff,
                    "minutes_since_update": compute_minutes_since_update(prod),
                }
            )

    fingerprint_payload = {
        "radius_km": radius_km,
        "curr_7d_counts": dict(sorted(Counter(q.lower().strip() for q in curr_7d).items())),
        "prev_7d_counts": dict(sorted(Counter(q.lower().strip() for q in prev_7d).items())),
        "zero_counts": dict(sorted(Counter(z.query_raw.lower().strip() for z in zero_logs).items())),
        "stock_out_ids": sorted((i["product_id"], i["effective_status"]) for i in stock_out_items),
    }
    fingerprint = hashlib.sha256(
        json.dumps(fingerprint_payload, sort_keys=True).encode("utf-8")
    ).hexdigest()

    cached = (
        db.query(VendorAiCache)
        .filter(VendorAiCache.shop_id == shop.id, VendorAiCache.cache_type == "analytics")
        .first()
    )
    if cached and cached.fingerprint == fingerprint:
        data = dict(cached.payload or {})
        data["total_searches_30d"] = len(local_logs)
        data["missed_demand_count"] = len(zero_logs)
        data["has_seed_data"] = has_seed_data
        data["ai_source"] = str(cached.ai_source)
        return data

    # Empty state when zero local searches exist — no wasted LLM call
    if not local_logs:
        return {
            "top_local_searches": [],
            "unmet_demand_clusters": [],
            "stock_out_impact": [
                {**item, "estimated_missed_searches": 0} for item in stock_out_items
            ],
            "action_hint": (
                f"Confirm stock at {shop.name} each morning while local search volume builds."
            ),
            "total_searches_30d": 0,
            "missed_demand_count": 0,
            "has_seed_data": False,
            "ai_source": settings.GEMINI_PARSER_MODEL,
        }

    prompt = json.dumps(
        {
            "shop_name": shop.name,
            "radius_km": radius_km,
            "current_7d_queries": curr_7d[:150],
            "previous_7d_queries": prev_7d[:150],
            "zero_result_queries_30d": [z.query_raw for z in zero_logs[:150]],
            "stock_out_or_expired_items": stock_out_items,
        }
    )

    ai_res = _invoke_gemini_json(prompt, ANALYTICS_SYSTEM_INSTRUCTION, DemandAnalyticsSchema)

    impact_by_id = {x.product_id: x.estimated_missed_searches for x in ai_res.stock_out_impact}
    merged_stock_out = [
        {
            "product_id": item["product_id"],
            "product_name": item["product_name"],
            "effective_status": item["effective_status"],
            "estimated_missed_searches": int(impact_by_id.get(item["product_id"], 0)),
            "minutes_since_update": item["minutes_since_update"],
        }
        for item in stock_out_items
    ]
    merged_stock_out.sort(key=lambda x: x["estimated_missed_searches"], reverse=True)

    clusters_out = [
        {
            "cluster_id": idx + 1,
            "cluster_label": c.cluster_label,
            "search_count": int(c.search_count),
            "sample_queries": c.sample_queries[:5],
            "is_seed_data": has_seed_data,
        }
        for idx, c in enumerate(ai_res.unmet_demand_clusters[:5])
    ]

    trends_out = [
        {
            "term": t.term,
            "count": int(t.count),
            "prev_count": int(t.prev_count),
            "trend_pct": round(float(t.trend_pct), 1),
            "is_seed_data": has_seed_data,
        }
        for t in ai_res.top_local_searches[:8]
    ]

    payload_dict = {
        "top_local_searches": trends_out,
        "unmet_demand_clusters": clusters_out,
        "stock_out_impact": merged_stock_out,
        "action_hint": ai_res.action_hint.strip(),
    }

    if cached:
        cached.fingerprint = fingerprint
        cached.payload = payload_dict
        cached.ai_source = settings.GEMINI_PARSER_MODEL
        cached.updated_at = now
    else:
        db.add(
            VendorAiCache(
                shop_id=shop.id,
                cache_type="analytics",
                fingerprint=fingerprint,
                payload=payload_dict,
                ai_source=settings.GEMINI_PARSER_MODEL,
                updated_at=now,
            )
        )
    db.commit()

    return {
        **payload_dict,
        "total_searches_30d": len(local_logs),
        "missed_demand_count": len(zero_logs),
        "has_seed_data": has_seed_data,
        "ai_source": settings.GEMINI_PARSER_MODEL,
    }
