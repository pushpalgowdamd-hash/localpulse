# API Contract (FastAPI Backend)

Base URL: `/api/v1`

## 1. Auth
- `POST /auth/login`
  - Request: `{ "phone": "+919876543210", "otp": "123456", "role": "vendor" }`
  - Response: `{ "access_token": "<jwt>", "user": { "id": "...", "name": "...", "role": "vendor", "shop_id": "..." } }`

## 2. Customer Discovery & Search
- `GET /shops/nearby?lat=13.2473&lng=77.7130&radius_km=5&q=milk`
  - Normalizes `q` using `search_engine.py` (English/Kannada/Hindi synonyms + RapidFuzz + TF-IDF).
  - Computes effective stock status dynamically: if `(now - last_updated_at) > ttl_hours`, effective status = `UNCONFIRMED`.
  - Logs search into `search_logs` with `results_count`.
- `GET /shops/{shop_id}`
  - Increments `profile_views` and returns shop details + all products with computed `effective_status`.

## 3. Vendor 1-Tap Live Stock & Offers
- `PATCH /products/{product_id}/status`
  - Request: `{ "stock_status": "OUT_OF_STOCK" }` (or `IN_STOCK`, `LOW_STOCK`)
  - Updates `stock_status` and resets `last_updated_at = NOW()`.
- `POST /shops/{shop_id}/confirm-all`
  - Morning 1-tap reset: sets `last_updated_at = NOW()` for all `IN_STOCK` / `LOW_STOCK` products of that shop.
- `POST /shops/{shop_id}/products`
  - Adds a new product or festival special offer.

## 4. WhatsApp Pickup Reservation
- `POST /reservations/whatsapp-link`
  - Request: `{ "product_id": "prod-1", "shop_id": "shop-1", "customer_name": "Pushpal", "quantity": 2 }`
  - Response: `{ "reference_code": "RES-4821", "expires_in_minutes": 15, "whatsapp_url": "https://wa.me/..." }`

## 5. Crowdsourced Stock Report (GPS Verified)
- `POST /reports/stock`
  - Request: `{ "product_id": "prod-1", "reported_status": "OUT_OF_STOCK", "reporter_lat": 13.2482, "reporter_lng": 77.7141, "bypass_gps": false }`
  - Validates reporter is within `150m` of the shop (unless `bypass_gps=true` for demo).
  - Transitions product to `UNCONFIRMED` and recalculates `reliability_score`.

## 6. Vendor ML Market Analytics
- `GET /vendor/{shop_id}/analytics?radius_km=3`
  - Returns `profile_views`, `reliability_score`, `top_local_searches` (with `trend_pct`), `unmet_demand_clusters` (DBSCAN), and `stock_out_impact`.

## 7. Admin Moderation
- `GET /admin/overview`
- `PATCH /admin/shops/{shop_id}/verify`
- `PATCH /admin/reports/{report_id}` (`VERIFIED` or `DISMISSED`)
