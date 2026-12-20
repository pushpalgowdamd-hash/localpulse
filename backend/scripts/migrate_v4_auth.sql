-- LocalPulse v4 Migration: Production Supabase Auth (Google OAuth + Email/Password)
-- Idempotent — safe to run in Supabase SQL Editor.

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS email VARCHAR(255),
  ADD COLUMN IF NOT EXISTS avatar_url TEXT,
  ADD COLUMN IF NOT EXISTS supabase_uid VARCHAR(128);

-- Allow email/Google signups before a phone/WhatsApp number is provided
ALTER TABLE users
  ALTER COLUMN phone DROP NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique
  ON users (LOWER(email)) WHERE email IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_supabase_uid_unique
  ON users (supabase_uid) WHERE supabase_uid IS NOT NULL;

-- To promote a real user to Admin (run manually in Supabase SQL Editor):
-- UPDATE users SET role = 'admin' WHERE LOWER(email) = 'your-admin@example.com';
