# Master Prompt for Antigravity IDE (Apple / Nike Premium Edition)

Copy and paste the prompt below into Antigravity after extracting this folder into your workspace:

---

You are building the **Local Business Promotion & Market Analytics Portal** full-stack web application + ML analytics engine.

**Step 1 — Read All Specs First (ESPECIALLY Design Craft):**
Read `AGENT_RULES.md` and every file inside `docs/` (`PRD.md`, `ARCHITECTURE.md`, `SCHEMA.sql`, `API_CONTRACT.md`, `ML_SPEC.md`, `DESIGN_SYSTEM.md`) plus `scripts/seed_data.json`. Follow them strictly. Do NOT add e-commerce carts, delivery tracking, or online payments.

**Visual Craft Mandate (CRITICAL — ZERO AI SLOP):**
The frontend MUST look like an **Apple / Nike / Linear** product—NOT a generic AI-generated Tailwind site:
- **Palette:** Pure white (`#FFFFFF`), Apple alabaster (`#F5F5F7`), obsidian black (`#111111`), neutral slate (`#6E6E73`), and crisp `1px solid #E5E5E7` hairlines.
- **Strictly Forbidden:** NO purple/indigo gradients, NO emojis in headings/buttons/navbars, NO glowing drop shadows, NO neon full-card backgrounds, NO cliché 3-card SaaS hero sections, and NO default blue Leaflet pins.
- **Typography:** `Inter` with tight display tracking (`tracking-[-0.03em]`), uppercase tracked micro-labels (`text-[11px] uppercase tracking-[0.1em]`), and `tabular-nums` on every price, distance, score, and timestamp.
- **Status Indicators:** Use a refined 7px circular status dot + crisp text inside a white hairline pill—never loud pastel badges.
- **Map:** Use **CartoDB Positron** monochrome light tiles (`https://{s}.basemaps.cartocdn.com/light_all/{z}/{x}/{y}{r}.png`) with custom minimalist white/black `divIcon` pill markers containing a 7px status dot.
- **Charts:** Monochrome obsidian (`#111111`) Recharts bars with ultra-light `#F0F0F2` horizontal gridlines and clean black/white hover tooltips.

**Step 2 — Build the Backend (`/backend`) in FastAPI (Python):**
1. Set up SQLAlchemy models matching `docs/SCHEMA.sql` (SQLite by default for zero-config local run, PostgreSQL/PostGIS when `DATABASE_URL` is Postgres).
2. Implement `scripts/seed_db.py` to load `scripts/seed_data.json`.
3. Implement all ML modules in `backend/app/ml/`:
   - `search_engine.py`: English/Kannada/Hindi synonym map + TF-IDF cosine similarity + RapidFuzz.
   - `demand_clustering.py`: DBSCAN clustering on zero-result `search_logs` within 3 km.
   - `reliability.py`: Bayesian smoothed rating + exponential TTL time decay.
   - `trends.py`: 7-day rolling search surge detection.
4. Implement all REST endpoints in `docs/API_CONTRACT.md` (dynamic TTL expiry to `UNCONFIRMED`, 1-tap vendor stock toggle, morning confirm-all reset, WhatsApp reservation deep-link generator, GPS-verified stock reporting with `bypass_gps` dev option, Admin moderation).
5. Configure CORS for `http://localhost:3000`.

**Step 3 — Build the Frontend (`/frontend`) in Next.js (App Router + TypeScript + Tailwind CSS):**
1. **Top Navigation (`Navbar.tsx`):** Sticky translucent white header (`bg-white/85 backdrop-blur-md border-b border-[#E5E5E7]`), tracked uppercase wordmark, crisp text navigation links (`Discover`, `Vendor`, `Analytics`, `Admin`) with an active black underline.
2. **Customer Discovery (`/`):** Minimalist rounded-full search bar + understated filter pills above a 60/40 split view (hairline-divided shop list on the left + sticky CartoDB Positron map with custom pill markers on the right).
3. **Shop Detail (`/shop/[id]`):** Architectural header with verified check, reliability index, and an Apple-spec-sheet style inventory list with exact `"Updated Xm ago"` timestamps, solid black pill `Reserve` button (WhatsApp link + 15-min code modal), and quiet `Report mismatch` link.
4. **Vendor Console (`/vendor`):** Precision mobile-first interface with a prominent solid black `Confirm All Stock` pill button, tactile segmented status toggles (`In | Low | Out`) with instant optimistic UI updates, and a clean slide-over/modal to add products or festival offers.
5. **Vendor ML Analytics (`/vendor/analytics`):** Hairline-divided KPI bar (`Profile Views`, `Reliability Index`, `Missed Demand`), monochrome Recharts bar chart of Top Local Searches with trend deltas, and an editorial **Unmet Demand (DBSCAN)** table.
6. **Admin Portal (`/admin`):** Clean monochrome moderation table for verifying shops and resolving customer stock reports.

**Step 4 — Verify & Run:**
1. Install backend dependencies, run `scripts/seed_db.py`, and start FastAPI on port `8000`.
2. Install frontend dependencies and start Next.js on port `3000`.
3. Test the full loop: search `"haalu"`, toggle stock on `/vendor`, verify `/vendor/analytics` renders the monochrome charts & DBSCAN clusters, and visually audit every screen to ensure zero AI-slop styling and zero runtime errors.
