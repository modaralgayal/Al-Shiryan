-- ============================================================================
-- 0007_prescription_form (prescription form redesign, client amendments)
-- ADDITIVE only. Passes the migrator guard.
--
-- Adds: patient snapshot columns on prescriptions, prescription date, per-line
-- instructions, dispensing pharmacist name, and a default for the legacy `dose`
-- column (dose is no longer written; it is stated inside the instructions).
--
-- PENDING (NOT in this file, needs integrator decision): prescriptions.patient_id
-- must become NULLABLE so a prescription can be issued without an EHR record.
-- That requires `ALTER COLUMN patient_id DROP NOT NULL`, which the migrator guard
-- blocks (ALTER ... DROP). Until that is approved and applied, a prescription
-- without a patient cannot be stored in the real database.
-- ============================================================================
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_code text;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_name text;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_date_of_birth text;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_contact_number text;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_age integer;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_gender text;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS patient_weight_kg numeric;
ALTER TABLE prescriptions ADD COLUMN IF NOT EXISTS prescription_date text;

ALTER TABLE prescription_items ADD COLUMN IF NOT EXISTS instructions text;
ALTER TABLE prescription_items ALTER COLUMN dose SET DEFAULT '';

ALTER TABLE pharmacist_dispenses ADD COLUMN IF NOT EXISTS pharmacist_name text;

CREATE INDEX IF NOT EXISTS ix_prescriptions_patient_code ON prescriptions (patient_code) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS ix_prescriptions_code ON prescriptions (prescription_code) WHERE deleted_at IS NULL;
