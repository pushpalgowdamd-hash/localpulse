-- LocalPulse v2 Migration (Idempotent — safe to run in Supabase SQL Editor)

-- 1. Shop photo columns (already present on newer DBs; safe IF NOT EXISTS)
ALTER TABLE shops
  ADD COLUMN IF NOT EXISTS photo_url TEXT,
  ADD COLUMN IF NOT EXISTS photo_urls JSONB DEFAULT '[]'::jsonb;

-- 2. Product brand & quantity columns
ALTER TABLE products
  ADD COLUMN IF NOT EXISTS brand VARCHAR(100),
  ADD COLUMN IF NOT EXISTS quantity INTEGER;

-- 3. WhatsApp parser source attribution column
ALTER TABLE whatsapp_update_logs
  ADD COLUMN IF NOT EXISTS parser_source VARCHAR(40);

-- 4. Cached multilingual embeddings (gemini-embedding-2, 768-dim)
CREATE TABLE IF NOT EXISTS embedding_cache (
  text_key TEXT PRIMARY KEY,
  model VARCHAR(64) NOT NULL DEFAULT 'gemini-embedding-2',
  embedding DOUBLE PRECISION[] NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Cached one-line Vendor Action Hint per shop
CREATE TABLE IF NOT EXISTS vendor_hint_cache (
  shop_id UUID PRIMARY KEY REFERENCES shops(id) ON DELETE CASCADE,
  fingerprint VARCHAR(64) NOT NULL,
  hint_text TEXT NOT NULL,
  source VARCHAR(40) NOT NULL DEFAULT 'deterministic',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 6. Idempotent demo customer account (safe default; customize phone via DEMO_CUSTOMER_PHONE)
INSERT INTO users (id, name, phone, role)
VALUES (uuid_generate_v4(), 'Demo Customer', '919800000099', 'customer')
ON CONFLICT (phone) DO NOTHING;

-- 7. Supabase Storage bucket note (create manually in Storage UI or via SQL if permitted):
-- INSERT INTO storage.buckets (id, name, public)
-- VALUES ('shop-photos', 'shop-photos', true)
-- ON CONFLICT (id) DO NOTHING;
