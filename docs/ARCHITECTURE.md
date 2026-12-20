# System Architecture & Tech Stack

## 1. Tech Stack
- **Frontend:** Next.js 14 (App Router) + TypeScript + Tailwind CSS + Framer Motion
  - **Maps:** `maplibre-gl` 3D geo-map with OpenFreeMap Liberty tiles and live user GPS marker.
  - **Charts:** `recharts` for 7-day rolling search trend bars.
  - **Data Fetching:** `@tanstack/react-query` (optimistic UI for 1-tap vendor toggles).
  - **Icons:** `lucide-react`.
- **Backend:** FastAPI (Python 3.11+) + Uvicorn + Pydantic v2 + SQLAlchemy 2.0
  - **Background Jobs:** `APScheduler` (periodic **Gemini Trust & Freshness Score** refresh).
  - **Auth:** JWT-based role auth (`customer`, `vendor`, `admin`) with configurable demo OTP (`123456`).
- **Database:** Supabase PostgreSQL 17 with **PostGIS** extension (`GEOGRAPHY(Point, 4326)` + GIST index) and **Supabase Storage** for storefront photos.
- **Unified AI Layer (`backend/app/services/gemini_service.py`):**
  - Powered solely by **Gemini 3.5 Flash-Lite** (`google-genai` Interactions API, `thinking_level: "minimal"`, structured JSON `response_format`).
  - Zero heavy local ML libraries (`scikit-learn`, `scipy`, `numpy`, `pandas`, `rapidfuzz` removed).
  - Persistent caching in PostgreSQL `vendor_ai_cache` table keyed by SHA-256 fingerprints.

## 2. Monorepo Directory Structure
```text
local-vendor/
├── docs/
│   ├── PRD.md
│   ├── ARCHITECTURE.md
│   ├── SCHEMA.sql
│   ├── API_CONTRACT.md
│   ├── ML_SPEC.md
│   └── DESIGN_SYSTEM.md
├── backend/
│   ├── app/
│   │   ├── main.py
│   │   ├── config.py
│   │   ├── database.py
│   │   ├── models.py
│   │   ├── schemas.py
│   │   ├── auth.py
│   │   ├── services/
│   │   │   ├── gemini_service.py   # Unified Gemini 3.5 Flash-Lite layer
│   │   │   ├── geo_service.py
│   │   │   ├── ttl_service.py
│   │   │   └── whatsapp_service.py
│   │   └── routers/
│   │       ├── admin.py
│   │       ├── analytics.py
│   │       ├── auth.py
│   │       ├── health.py
│   │       ├── products.py
│   │       ├── reports.py
│   │       ├── reservations.py
│   │       ├── search.py
│   │       ├── shops.py
│   │       ├── uploads.py
│   │       └── whatsapp.py
│   ├── scripts/
│   │   ├── migrate_v2.sql
│   │   └── migrate_v3_gemini.sql
│   ├── requirements.txt
│   └── .env.example
└── frontend/
    └── src/
        ├── app/
        │   ├── page.tsx            # Customer Discover + 3D Map
        │   ├── auth/page.tsx       # Split-screen Auth + Demo Access
        │   ├── shop/[id]/page.tsx  # Shop Inventory + WhatsApp Reserve
        │   ├── vendor/page.tsx     # Stock Console + WA Quick Update
        │   ├── vendor/register/page.tsx
        │   ├── analytics/page.tsx  # Market Analytics
        │   └── admin/page.tsx      # Admin + Field Survey Gallery
        ├── components/
        ├── contexts/
        ├── hooks/
        └── lib/
```
