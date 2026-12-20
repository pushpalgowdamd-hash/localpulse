# UI/UX Design System — LocalPulse Tactile Neo-Brutalist Standard

## 1. Locked Palette
- **Hero Sun Yellow:** `#FFCC29`
- **Warm Cream Canvas:** `#FFF8EB`
- **Pure White Cards:** `#FFFFFF`
- **Deep Ink (text, borders, hard shadows):** `#18132B`
- **Royal Blue Highlight:** `#2B50EC`
- **Coral Accent (logo dot, hovers, Out of Stock):** `#FF5A36`
- **Fresh Emerald (In Stock / live dot):** `#10B981`
- **Hot Pink Sticker (promo badges only):** `#EC4899`

## 2. Tactile Neo-Brutalist Surfaces
- Crisp `2px solid #18132B` borders on buttons, pills, inputs, and cards.
- Hard offset shadows: `4px 4px 0px #18132B` on primary elements, `2px 2px 0px #18132B` on compact badges, `6px 6px 0px #18132B` on hero frames.
- No dark mode, no neon glows, no blurry purple gradients, no sparkle/4-point-star icons.

## 3. Typography
- Display headings: `Plus Jakarta Sans` (`font-display`)
- Body & UI: `Inter` (`font-sans`)
- Always apply `tabular-nums` on prices, distances, reliability scores, and timestamps.

## 4. Location-Agnostic Copy
- Never hardcode locality names or shop counts. Always populate locality badges, hero counts, and distances dynamically from live browser geolocation + PostGIS `ST_Distance`.
