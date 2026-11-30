-- ============================================================================
-- 0010_privacy_ack: record when a doctor / pharmacist accepted the
-- copyright + confidentiality undertaking. NULL = not yet accepted.
-- ADDITIVE only. Passes the migrator guard.
-- ============================================================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS privacy_accepted_at timestamptz;
