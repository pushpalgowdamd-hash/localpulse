# UI/UX Design System — Apple / Nike Editorial Standard

## 1. Aesthetic Philosophy (STRICT ANTI-AI-SLOP)
This application MUST look like it was crafted by an industrial design team at **Apple**, **Nike**, or **Linear**—NOT a generic AI-generated Tailwind template.

### STRICTLY FORBIDDEN:
- **NO** purple/indigo/blue gradients.
- **NO** emojis anywhere in the UI. Use crisp `lucide-react` icons with `strokeWidth={1.5}` only where functionally required.
- **NO** glowing shadows, glassmorphism blobs, animated neon borders, or bouncy hover animations.
- **NO** generic SaaS marketing hero sections or placeholder banners.

## 2. Color Palette (90 / 8 / 2 Discipline)
- **Canvas & Surfaces (90%):**
  - Primary Canvas: `#FFFFFF` (Pure White)
  - Secondary Surface / Recessed Panel: `#F5F5F7` (Apple Alabaster)
  - Hairline Dividers & Borders: `#E5E5E7` (1px solid)
- **Typography & Primary Actions (8%):**
  - Primary Ink / CTA Fill: `#111111` (Obsidian Black) — Primary buttons are solid `#111111` pills (`rounded-full`) with `#FFFFFF` text, hovering to `#2C2C2E`.
  - Secondary Ink: `#6E6E73` (Neutral Slate)
  - Muted Metadata: `#86868B`
- **Functional Status Dots ONLY (2%):**
  - Display live stock using a **minimal 7px circular status dot + crisp dark text** inside a clean hairline pill (`bg-white border border-[#E5E5E7]`):
    - `IN_STOCK`: `#16A34A` dot + `"In Stock"`
    - `LOW_STOCK`: `#D97706` dot + `"Low Stock"`
    - `UNCONFIRMED`: `#71717A` hollow dot + `"Unconfirmed"`
    - `OUT_OF_STOCK`: `#DC2626` dot + `"Out of Stock"`
