-- ============================================================================
-- DANGER MIGRATION — 0009_ehr_legacy_drop
--
-- NOT in src/db/migrations/. The normal migrator refuses DROP statements, and this
-- file must never run automatically. Apply only through the db:danger gates
-- (ALLOW_DESTRUCTIVE_MIGRATIONS=1, CONFIRM_MIGRATION_NAME, and PROD_DESTRUCTIVE_TOKEN
-- in production) after the EHR migration 0006 is live and verified.
--
-- Removes the pre-EHR patient columns. The client confirmed there is no real
-- patient data (test environment), so the removal is not expected to lose data.
-- Confirm the database is still a test database before applying.
-- ============================================================================

ALTER TABLE patients DROP COLUMN IF EXISTS age;
ALTER TABLE patients DROP COLUMN IF EXISTS phone;
ALTER TABLE patients DROP COLUMN IF EXISTS emergency_contact;
ALTER TABLE patients DROP COLUMN IF EXISTS id_number;
ALTER TABLE patients DROP COLUMN IF EXISTS weight_kg;
