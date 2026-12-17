# Workspace Agent Rules (Antigravity)

1. **Anti-AI-Slop Visual Mandate:** Strictly obey `docs/DESIGN_SYSTEM.md`. Zero purple/blue gradients, zero emojis in UI, zero neon glows, zero default Leaflet blue pins, zero cluttered marketing hero sections. Aim for **Apple / Nike editorial minimalism**: pure white `#FFFFFF`, alabaster `#F5F5F7`, obsidian `#111111`, 1px `#E5E5E7` hairlines, `tabular-nums`, and CartoDB Positron monochrome map tiles.
2. **Strict Scope:** Follow `docs/PRD.md`. Do NOT add shopping carts, online payments, or delivery tracking.
3. **Read Specs First:** Verify routes against `docs/API_CONTRACT.md` and tables against `docs/SCHEMA.sql` before writing code.
4. **Dynamic TTL Computation:** Always compute `effective_status = 'UNCONFIRMED'` on read when `(now - last_updated_at) > ttl_hours`.
5. **Zero-Friction Local Run:** Support SQLite by default (`DATABASE_URL=sqlite:///./localpulse.db`) AND PostgreSQL/PostGIS when a Postgres URL is provided.
6. **Type Safety:** Strict TypeScript interfaces on frontend (`src/lib/types.ts`) and Pydantic v2 models on backend.
7. **Seed Data:** Always load `scripts/seed_data.json` via `scripts/seed_db.py` so the map, vendor console, and ML analytics charts are immediately populated on first launch.
