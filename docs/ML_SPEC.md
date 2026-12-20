# Gemini AI Intelligence Layer Specification

All intelligent search, parsing, scoring, and analytics logic lives in a single clean service: `backend/app/services/gemini_service.py`, powered exclusively by **Gemini 3.5 Flash-Lite** (`google-genai` Interactions API, `thinking_level: "minimal"`, structured JSON `response_format`).

## 1. Gemini Semantic Search (`search_catalog`)
- Accepts raw customer query (any typo, slang, Kannada/Kanglish, Hindi/Hinglish, or English — e.g. `"musuru"`, `"dood"`, `"halu"`, `"curd"`) plus the nearby catalog list (`id`, `name`, `category`, `brand`).
- Returns exact matched `product_id` UUIDs, canonical English name, and relevance score `0–100`.
- Short in-memory TTL cache (5 minutes) avoids redundant API calls for repeated queries.

## 2. WhatsApp Stock-Update Parser (`parse_vendor_update`)
- Passes the vendor's raw message and that shop's real DB product list (`id`, `name`, `category`, `brand`) directly to `gemini-3.5-flash-lite`.
- Returns exact matched `product_id`, extracted `quantity` (ignoring pack sizes like `500ml`/`250g`/`5kg`), and `status` (`IN_STOCK` / `LOW_STOCK` / `OUT_OF_STOCK`).

## 3. Gemini Trust & Freshness Score (`evaluate_shop_reliability`)
- Evaluates a fair `0–100` reliability score plus a 1-sentence plain-English explanation from real stock-update freshness timestamps, customer stock report outcomes (`VERIFIED` / `DISMISSED` / `PENDING`), and pickup reservation activity.
- Cached in PostgreSQL `vendor_ai_cache` (`cache_type='reliability'`) keyed by SHA-256 fingerprint; refreshed only when stock or report telemetry changes.

## 4. Gemini Demand Grouping & Trend Insights (`analyze_demand_and_trends`)
- Groups the vendor's recent 3 km zero-result queries (English, Kannada, Hindi, typos, slang) into clean demand topics (e.g., grouping `"haalu"`, `"dood"`, `"milk"` together).
- Computes 7-day rolling trend deltas (`top_local_searches`), estimates `stock_out_impact`, and generates a concise 1-sentence **Vendor Action Hint**.
- Cached in PostgreSQL `vendor_ai_cache` (`cache_type='analytics'`) keyed by SHA-256 fingerprint for instant dashboard loads.

## 5. Transparency & Error Handling
- Successful responses explicitly return `ai_source: "gemini-3.5-flash-lite"`.
- If `GEMINI_API_KEY` is missing or the API fails, endpoints return explicit HTTP `503` error messages and log the exact cause — no silent fake fallbacks.
