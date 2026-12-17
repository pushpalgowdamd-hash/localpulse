# System Architecture & Tech Stack

## 1. Tech Stack
- **Frontend:** Next.js 14+ (App Router) + TypeScript + Tailwind CSS + PWA Manifest
  - **Maps:** `leaflet` + `react-leaflet` using **CartoDB Positron** light monochrome tiles (`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png`) and custom HTML `divIcon` markers (NEVER use default blue Leaflet pins).
  - **Charts:** `recharts` styled in crisp monochrome obsidian/slate tones.
  - **Data Fetching:** `@tanstack/react-query` (optimistic UI for 1-tap vendor toggles).
  - **Icons:** `lucide-react` (thin `strokeWidth={1.5}` or `1.75` for refined Swiss/Apple look).
- **Backend:** FastAPI (Python 3.11+) + Uvicorn + Pydantic v2 + SQLAlchemy 2.0
  - **Background Jobs:** `APScheduler` (periodic TTL expiry check & analytics aggregation).
  - **Auth:** JWT-based role auth (`customer`, `vendor`, `admin`) with dev OTP login (`123456`) for instant testing + hook for Firebase/Twilio OTP.
- **Database:** PostgreSQL 15+ with **PostGIS** extension (Supabase/Docker).
  - *Zero-Config Local Mode:* Support SQLite + Haversine distance calculation when `DATABASE_URL` starts with `sqlite://`, while keeping full PostGIS SQL in `docs/SCHEMA.sql`.
- **ML / Analytics Engine (`backend/app/ml/`):**
  - `scikit-learn` (TF-IDF, Cosine Similarity, DBSCAN clustering)
  - `rapidfuzz` (Levenshtein fuzzy string matching)
  - `numpy` & `pandas` (reliability score decay & rolling trend detection)

## 2. Monorepo Directory Structure
```text
local-business-portal/
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── SCHEMA.sql
│   ├── API_CONTRACT.md
│   ├── ML_SPEC.md
│   └── DESIGN_SYSTEM.md
├── AGENT_RULES.md
├── scripts/
│   ├── seed_data.json
│   └── seed_db.py
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── auth.py
│   │   ├── services/
│   │   │   ├── ttl_service.py
│   │   │   └── whatsapp_service.py
│   │   ├── ml/
│   │   │   ├── search_engine.py
│   │   │   ├── demand_clustering.py
│   │   │   ├── reliability.py
│   │   │   └── trends.py
│   │   └── routers/
│   │       ├── auth.py
│   │       ├── shops.py
│   │       ├── products.py
│   │       ├── reservations.py
│   │       ├── reports.py
│   │       ├── analytics.py
│   │       └── admin.py
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    ├── src/
    │   ├── app/
    │   │   ├── layout.tsx
    │   │   ├── page.tsx
    │   │   ├── shop/[id]/page.tsx
    │   │   ├── vendor/page.tsx
    │   │   ├── vendor/analytics/page.tsx
    │   │   └── admin/page.tsx
    │   ├── components/
    │   │   ├── MapView.tsx
    │   │   ├── StockIndicator.tsx
    │   │   ├── VendorProductRow.tsx
    │   │   └── Navbar.tsx
    │   └── lib/
    │       ├── api.ts
    │       └── types.ts
    ├── public/manifest.json
    ├── package.json
    └── .env.local.example
```
