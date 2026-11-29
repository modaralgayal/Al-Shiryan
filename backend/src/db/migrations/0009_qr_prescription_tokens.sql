-- ============================================================================
-- 0009_qr_prescription_tokens: QR access to a single prescription.
-- ADDITIVE only (new table). Passes the migrator guard.
-- ============================================================================
CREATE TABLE IF NOT EXISTS qr_prescription_tokens (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash     text NOT NULL UNIQUE,
  prescription_id uuid NOT NULL REFERENCES prescriptions(id) ON DELETE RESTRICT,
  created_by     uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expires_at     timestamptz NOT NULL,
  attempts       integer NOT NULL DEFAULT 0,
  max_attempts   integer NOT NULL DEFAULT 5,
  created_at     timestamptz NOT NULL DEFAULT now()
);
