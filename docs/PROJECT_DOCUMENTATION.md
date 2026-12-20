# LocalPulse — Complete Project Documentation

**LocalPulse** is a **Full-Stack Web Application** and **Progressive Web App (PWA)** for hyperlocal shop inventory discovery, 1-tap vendor stock updates, WhatsApp pickup reservations, and ML-powered local demand analytics.

---

## 1. Specification & Agent Files
- `AGENT_RULES.md` — Core workspace rules and anti-slop guidelines.
- `ANTIGRAVITY_PROMPT.md` — Initial build specification.
- `docs/PRD.md` — Product Requirements Document (in-scope & out-of-scope boundaries).
- `docs/ARCHITECTURE.md` — System architecture and directory layout.
- `docs/SCHEMA.sql` — Supabase PostgreSQL + PostGIS schema, enums, and GIST spatial index.
- `docs/API_CONTRACT.md` — REST API endpoints under `/api/v1`.
- `docs/ML_SPEC.md` — Search, clustering, reliability, and trend formulas.
- `docs/DESIGN_SYSTEM.md` — Visual design tokens and UI standards.

---

## 2. Tech Stack Overview
- **Frontend**: Next.js 14 (App Router), TypeScript, Tailwind CSS, TanStack React Query, Framer Motion, Leaflet / React-Leaflet, Recharts, PWA Manifest (`frontend/public/manifest.json`). Hosted on **Vercel**.
- **Backend**: FastAPI (Python), Uvicorn, SQLAlchemy 2.0, Pydantic v2, PyJWT, APScheduler, `psycopg[binary]`. Hosted on **Render**.
- **Database**: **Supabase PostgreSQL 17 + PostGIS 3.3.7** (`GEOGRAPHY(Point, 4326)` with GIST spatial index `idx_shops_location`).
- **ML / NLP Engine**: `scikit-learn`, `rapidfuzz`, `numpy`, `pandas`.

---

## 3. Frontend Architecture (`/frontend`)

### Pages & Dynamic Routes (`frontend/src/app/`)
- `/` (`page.tsx`) — Customer Discovery 60/40 split view: multilingual search bar, category filters, shop cards, and live Leaflet map.
- `/shop/[id]` (`shop/[id]/page.tsx`) — Next.js dynamic bracket route matching any shop UUID. Displays live product inventory, `"Updated Xm ago"` timestamps, WhatsApp 15-minute reservation modal, and GPS-verified stock mismatch reporting.
- `/login` (`login/page.tsx`) — Phone + OTP authentication with collapsible **Judge Demo Access** helper (`Vendor: Shree Guna Store`, `Vendor: Haryana Jalebi Centre`, `Admin`).
- `/vendor` (`vendor/page.tsx`) — Protected vendor console (`require_vendor`) strictly scoped to `user.shop_id`. Includes `Confirm All Stock`, `Add Item / Offer`, segmented `In | Low | Out` toggles, and **WhatsApp Quick Update** webhook console + live log feed.
- `/vendor/analytics` (`vendor/analytics/page.tsx`) — Protected vendor analytics scoped to `user.shop_id`: animated KPIs, Recharts bar chart (`Top Local Searches`), DBSCAN `Unmet Demand`, and `Stock-Out & Expired Item Impact`.
- `/admin` (`admin/page.tsx`) — Protected admin portal (`require_admin`) with live `PostgreSQL / PostGIS` health strip (`/api/v1/health/db`), stock report moderation, and shop verification directory.

### Key Components & Libraries (`frontend/src/`)
- `components/Navbar.tsx` — Role-aware frosted navigation bar (`Discover | Sign In` for public, `Discover | Vendor | Analytics | Sign Out` for vendors, `Discover | Admin | Sign Out` for admins).
- `components/StarfieldBackground.tsx` — Fixed HTML5 `<canvas>` starfield background (`#050507` pitch-night canvas, 96 twinkling stars, occasional shooting star, `prefers-reduced-motion` support).
- `components/MapView.tsx` — Dark monochrome Leaflet map with custom pill markers and status dots.
- `components/StockIndicator.tsx` — Tinted status pills (`In Stock`, `Low Stock`, `Out of Stock`, `Unconfirmed`).
- `components/VendorProductRow.tsx` — Optimistic `In | Low | Out` segmented toggle row.
- `components/ProtectedRoute.tsx` — Role-based route guard redirecting unauthorized/unauthenticated users to `/login`.
- `components/CountUpNumber.tsx` — Animated KPI counter.
- `contexts/AuthContext.tsx`, `lib/auth.ts`, `lib/api.ts`, `lib/types.ts` — JWT storage, session validation (`/api/v1/auth/me`), and typed API client pointing to `NEXT_PUBLIC_API_URL` (defaulting to `https://localpulse-i5ui.onrender.com/api/v1` in production and `http://localhost:8000/api/v1` in development).

---

## 4. Backend Architecture (`/backend`)

### Core & Auth (`backend/app/`)
- `main.py` — FastAPI app initialization, CORS (`CORS_ORIGINS`), startup PostgreSQL/PostGIS verification, and APScheduler 15-minute reliability refresh job.
- `config.py` & `database.py` — Strict PostgreSQL/PostGIS connection via `DATABASE_URL` (`psycopg3` driver).
- `models.py` & `schemas.py` — SQLAlchemy 2.0 ORM models and Pydantic v2 request/response schemas.
- `auth.py` — PyJWT token creation/verification and RBAC dependencies (`get_current_user`, `require_vendor`, `require_admin`).

### API Routers (`backend/app/routers/`)
- `auth.py` — `POST /api/v1/auth/login` (OTP `123456`), `GET /api/v1/auth/me`.
- `shops.py` — `GET /api/v1/shops/nearby` (PostGIS `ST_DWithin` / `ST_Distance`, dynamic TTL `UNCONFIRMED`, live `search_logs` insert), `GET /api/v1/shops/{shop_id}` (increments `profile_views`).
- `products.py` — `PATCH /api/v1/products/{id}/status`, `POST /api/v1/shops/{shop_id}/confirm-all`, `POST /api/v1/shops/{shop_id}/products` (protected by `require_vendor` + shop ownership check).
- `reservations.py` — `POST /api/v1/reservations/whatsapp-link` (generates `RES-XXXX` 15-minute counter hold + `https://wa.me/` link).
- `reports.py` — `POST /api/v1/reports/stock` (150m Haversine GPS validation with `bypass_gps` dev flag).
- `analytics.py` — `GET /api/v1/vendor/{shop_id}/analytics` (protected by `require_vendor` + shop ownership check).
- `admin.py` — `GET /api/v1/admin/overview`, `PATCH /api/v1/admin/shops/{shop_id}/verify`, `PATCH /api/v1/admin/reports/{report_id}` (protected by `require_admin`).
- `whatsapp.py` — `POST /api/v1/whatsapp/webhook`, `GET /api/v1/whatsapp/logs` (protected by `require_vendor` + shop ownership check).
- `health.py` — `GET /api/v1/health/db` (protected by `require_admin`, returns PostgreSQL/PostGIS version and live table counts) + `GET /health` (public Render health check).

### Services (`backend/app/services/`)
- `ttl_service.py` — Computes `effective_status = 'UNCONFIRMED'` when `(now - last_updated_at) > ttl_hours`.
- `whatsapp_parser.py` — RapidFuzz + regex + multilingual synonym parser (`"curd, 2 packets left"` → `LOW_STOCK`, `"haalu out"` → `OUT_OF_STOCK`).
- `whatsapp_service.py` — Builds pre-filled `https://wa.me/` reservation URLs.
- `geo_service.py` — Haversine distance calculations for GPS report verification and ML radius filtering.

---

## 5. Database Schema & Seeding (`Supabase PostgreSQL + PostGIS`)
Tables defined in `docs/SCHEMA.sql` and seeded idempotently via `scripts/seed_supabase.py`:
1. `users` — 6 Chapparakallu vendors (`919800000001`–`919800000006`) + 1 admin (`919999999999`).
2. `shops` — 6 surveyed Chapparakallu shops (around `13.2793, 77.6257`) with `GEOGRAPHY(Point, 4326)` `location` column and GIST index.
3. `products` — 19 products across the 6 shops with category TTLs.
4. `search_logs` — Live customer search telemetry (`is_seed_data` flag).
5. `stock_reports` — GPS-verified customer mismatch reports.
6. `reservations` — 15-minute counter pickup hold codes.
7. `whatsapp_update_logs` — Parsed vendor WhatsApp webhook messages and bot replies.

---

## 6. Machine Learning & NLP Algorithms (`backend/app/ml/`)
1. **Multilingual & Fuzzy Product Search (`search_engine.py`)**:
   - Normalizes Kannada/Hindi/English synonyms (`haalu`/`doodh` → `milk`, `mosaru`/`dahi` → `curd`, `motte`/`anda` → `eggs`, `thuppa` → `ghee`, `akki` → `rice`, `sakkare`/`cheeni` → `sugar`, `enne`/`tel` → `oil`).
   - Hybrid scoring using **TF-IDF** (character n-grams `(2,4)` + word tokens) + **Cosine Similarity** (`scikit-learn`) + **RapidFuzz** `token_set_ratio` and token coverage checks.
2. **Unmet Demand Clustering (`demand_clustering.py`)**:
   - **DBSCAN** (`metric='cosine'`, `eps=0.45`, `min_samples=2`) over `TfidfVectorizer(analyzer='char_wb', ngram_range=(2, 4))` vectors of zero-result `search_logs` within 3 km.
3. **Dynamic Reliability Score (`reliability.py`)**:
   - **Bayesian Smoothed Accuracy** $A = (10 \times 0.85 + \text{accurate}) / (10 + \text{accurate} + \text{mismatches})$ combined with **Exponential TTL Decay** $F = \text{avg}(e^{-0.35 \cdot (\Delta t_i / \text{ttl}_i)})$ to produce a `0–100` score.
4. **Local Demand Trend Detection (`trends.py`)**:
   - **7-Day Rolling Window** comparison computing percentage surge/drop (`trend_pct`) per normalized search term within radius.

---

## 7. Deployment Configuration
- `render.yaml` — Render Python web service blueprint (`rootDir: backend`, `uvicorn app.main:app --host 0.0.0.0 --port $PORT`, `healthCheckPath: /health`).
- `frontend/vercel.json` — Vercel Next.js configuration.
- `.gitignore`, `backend/.env.example`, `frontend/.env.local.example` — Secret exclusion and environment variable templates.
- **Production URLs**:
  - Backend (Render): `https://localpulse-i5ui.onrender.com`
  - Frontend (Vercel): `https://localpulse-wine.vercel.app`
