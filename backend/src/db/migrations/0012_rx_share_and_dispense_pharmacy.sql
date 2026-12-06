-- ============================================================================
-- 0012_rx_share_and_dispense_pharmacy
--   1. Pharmacy / hospital name recorded on each dispense (shown on the record).
--   2. Share tokens for printed prescriptions: the QR code on a printed prescription opens a
--      public page that shows the prescription and can be saved as PDF. Longer-lived than the
--      15-minute patient QR tokens, because a printed prescription is scanned later.
-- ADDITIVE only. Passes the migrator guard.
-- ============================================================================
ALTER TABLE pharmacist_dispenses ADD COLUMN IF NOT EXISTS pharmacy_name text;

CREATE TABLE IF NOT EXISTS rx_share_tokens (
  token_hash      text PRIMARY KEY,
  prescription_id uuid NOT NULL REFERENCES prescriptions(id) ON DELETE RESTRICT,
  created_by      uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expires_at      timestamptz NOT NULL,
  created_at      timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_rx_share_tokens_prescription ON rx_share_tokens (prescription_id);
