# Product Requirements Document (PRD)
## Project: Local Business Promotion & Market Analytics Portal

### 1. Product Vision
A discovery-first, hyperlocal web portal (PWA) that connects nearby customers with local kirana, bakery, sweet, medical, and grocery shops. It solves three core problems:
1. **Vendors** lack affordable digital visibility and demand insights.
2. **Customers** waste trips walking to shops only to find daily essentials out of stock.
3. **Existing systems** require expensive POS/IoT hardware or force heavy e-commerce delivery logistics.

### 2. Target Users & Roles
- **Customer (Public / Phone OTP optional for reporting):** Discovers nearby shops on a live map, searches products with multilingual/fuzzy support, sees live timestamped stock status (`In Stock`, `Low Stock`, `Out of Stock`, `Unconfirmed`), reserves items for pickup via WhatsApp, and submits GPS-verified stock reports.
- **Vendor (Authenticated Shopkeeper):** Manages a 20–50 item fast-moving catalog, toggles stock in 1 tap (< 5 seconds), runs a 1-tap "Confirm All Stock" morning reset, posts offers/festival specials, and views local search-intent analytics (top searches, zero-result unmet demand clusters, stock-out impact).
- **Admin (Platform Moderator):** Verifies newly registered shops, reviews flagged/disputed stock reports, and monitors portal health.

### 3. Core MVP Features (In Scope)
1. **Map-First Customer Discovery:** Minimalist CartoDB Positron map centered on user GPS with custom monochrome pill markers and live stock status dots.
2. **Multilingual & Fuzzy Search:** Handles typos and local English/Kannada/Hindi transliterations (e.g., `haalu`, `doodh`, `milk`, `mosaru`, `curd`).
3. **Live Stock with TTL Auto-Decay:** Every product has `last_updated_at` and category-based `ttl_hours` (e.g., 6h for dairy/bakery, 48h for packaged groceries). Expired items automatically display as `UNCONFIRMED`.
4. **Vendor 1-Tap Stock Console (Mobile-First PWA):** Precision tactile product rows/cards for instant status toggles + 1-tap "Confirm Today's Stock" bar + Offers/Festival Specials manager.
5. **WhatsApp Pickup Reservation:** Generates a pre-filled `https://wa.me/` deep link with a reservation reference ID so customers can hold an item for 15 minutes without online payment or delivery.
6. **Trust Layer:** GPS-verified customer stock reports (within ~150m of shop) + **Gemini Trust & Freshness Score** (0–100, cached in PostgreSQL).
7. **Vendor Market Analytics Dashboard:** Shows Top Local Searches, Unmet Demand (**Gemini Demand Grouping & Trend Insights** within 3 km), Profile Views, Stock-Out Impact, and a cached **Vendor Action Hint**.

### 4. Strict Out-of-Scope (DO NOT BUILD)
- No online payment gateways (Razorpay/Stripe/UPI checkout).
- No delivery rider tracking, shipping logistics, or shopping cart checkout.
- No dynamic/surge pricing (local shops sell at fixed MRP or simple flat offers).
- No barcode scanner or external POS hardware integrations.
