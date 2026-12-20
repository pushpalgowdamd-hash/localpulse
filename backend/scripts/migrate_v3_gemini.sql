-- LocalPulse v3 Migration: Unified Gemini API Cache Table
-- Idempotent — safe to run in Supabase SQL Editor.

CREATE TABLE IF NOT EXISTS vendor_ai_cache (
  shop_id UUID NOT NULL REFERENCES shops(id) ON DELETE CASCADE,
  cache_type VARCHAR(32) NOT NULL, -- 'reliability' | 'analytics'
  fingerprint VARCHAR(64) NOT NULL,
  payload JSONB NOT NULL,
  ai_source VARCHAR(64) NOT NULL DEFAULT 'gemini-3.5-flash-lite',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (shop_id, cache_type)
);

-- Optional cleanup of superseded legacy cache tables (uncomment if desired):
-- DROP TABLE IF EXISTS embedding_cache;
-- DROP TABLE IF EXISTS vendor_hint_cache;
