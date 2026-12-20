# API Contract (FastAPI Backend)

Base URL: `/api/v1`

## 1. Auth
- `POST /auth/login` — OTP login for `customer`, `vendor`, and `admin` returning a real JWT.
- `POST /auth/signup` — Self-registration for `customer` or `vendor`.
- `GET /auth/demo-accounts` — Returns configurable demo account info for one-click access.
- `GET /auth/public-stats` — Live DB counts for `/auth`.
- `GET /auth/me` — Returns current authenticated user.

## 2. Customer Discovery & Gemini Semantic Search
- `GET /search?q=musuru&lat=13.2793&lng=77.6257&radius_km=5`
  - Powered by **Gemini 3.5 Flash-Lite** (`backend/app/services/gemini_service.py`).
  - Returns `{ query, canonical_query, ai_source, search_source, results_count, shops }`.
- `GET /shops/nearby?lat=...&lng=...&radius_km=1&auto_expand=true&q=...`
  - PostGIS distance sorting with progressive auto-radius expansion.
  - Exposes `X-Matched-Radius-Km`, `X-Search-Source`, and `X-Canonical-Query`.
  - Computes effective stock status dynamically: if `(now - last_updated_at) > ttl_hours`, effective status = `UNCONFIRMED`.
- `POST /shops/register` — 3-step shopkeeper onboarding with PostGIS pin & Supabase Storage photo URLs.
- `GET /shops/{shop_id}` — Increments `profile_views` and returns shop details + products.

## 3. Vendor 1-Tap Live Stock, Offers & WhatsApp Parser
- `PATCH /products/{product_id}/status` — Updates `stock_status`, resets `last_updated_at`, refreshes Gemini Trust & Freshness Score.
- `POST /shops/{shop_id}/confirm-all` — Morning 1-tap reset for all `IN_STOCK` / `LOW_STOCK` products.
- `POST /shops/{shop_id}/products` — Adds a new product or festival special offer.
- `POST /whatsapp/webhook` — Parses multilingual vendor messages via **Gemini 3.5 Flash-Lite** directly against that shop's real DB product list (`id`, `name`, `category`, `brand`). Returns `matched_product_name`, `parsed_quantity`, `parsed_status`, and `ai_source`.
- `GET /whatsapp/logs?shop_id=...` — Recent WhatsApp update logs scoped to the logged-in vendor.

## 4. Photo Uploads (Supabase Storage)
- `POST /uploads/shop-photo` — Uploads JPEG/PNG/WebP (max 5 MB) to Supabase Storage public bucket and returns public URL.

## 5. WhatsApp Pickup Reservation
- `POST /reservations/whatsapp-link` — Generates a 15-minute reservation code and pre-filled `https://wa.me/` link.

## 6. Crowdsourced Stock Report (GPS Verified)
- `POST /reports/stock` — Validates reporter is within `150m` of shop (or `bypass_gps=true`), transitions product to `UNCONFIRMED`, and refreshes the shop's **Gemini Trust & Freshness Score**.

## 7. Vendor Gemini Market Analytics
- `GET /vendor/{shop_id}/analytics?radius_km=3`
  - Dynamically scoped around each vendor's own registered PostGIS `(lat, lng)`.
  - Cached in PostgreSQL `vendor_ai_cache` keyed by SHA-256 fingerprint.
  - Returns `profile_views`, `reliability_score`, `reliability_explanation`, `top_local_searches`, `unmet_demand_clusters`, `stock_out_impact`, `action_hint`, and `ai_source`.

## 8. Admin Moderation
- `GET /admin/overview`
- `PATCH /admin/shops/{shop_id}/verify`
- `PATCH /admin/reports/{report_id}` (`VERIFIED` or `DISMISSED`)
- `GET /health/db`
