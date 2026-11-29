-- ============================================================================
-- EHR restructure (0006_ehr_patients)
-- ADDITIVE only — passes the migrator guard.
--
-- 1. Adds contact_number (new Patient Contact Number field).
-- 2. Gives the LEGACY NOT NULL columns (age, phone, emergency_contact) database
--    defaults so the new EHR can insert rows without writing them. The columns
--    themselves are removed later by db/danger/0009_ehr_legacy_drop.sql, which is
--    NOT run by the normal migrator.
-- 3. Creates qr_tokens for the patient QR access flow (token hashes only).
-- ============================================================================

ALTER TABLE patients ADD COLUMN IF NOT EXISTS contact_number text;
ALTER TABLE patients ALTER COLUMN age SET DEFAULT 0;
ALTER TABLE patients ALTER COLUMN phone SET DEFAULT '';
ALTER TABLE patients ALTER COLUMN emergency_contact SET DEFAULT '';

CREATE TABLE IF NOT EXISTS qr_tokens (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash   text NOT NULL UNIQUE,
  patient_id   uuid NOT NULL REFERENCES patients(id) ON DELETE RESTRICT,
  created_by   uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  expires_at   timestamptz NOT NULL,
  attempts     integer NOT NULL DEFAULT 0,
  max_attempts integer NOT NULL DEFAULT 5,
  created_at   timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_qr_tokens_patient_id ON qr_tokens (patient_id);
CREATE INDEX IF NOT EXISTS ix_qr_tokens_expires_at ON qr_tokens (expires_at);
