-- ============================================================================
-- 0013_partial_dispense
--   Pharmacists can dispense part of a line. quantity_dispensed counts the units given so
--   far; the rest of the line (amount - quantity_dispensed) stays active on the prescription.
--   Lines already marked 'given' were given in full, so they are backfilled to their amount.
-- ADDITIVE only. Passes the migrator guard.
-- ============================================================================
ALTER TABLE prescription_items ADD COLUMN IF NOT EXISTS quantity_dispensed integer NOT NULL DEFAULT 0;

UPDATE prescription_items
   SET quantity_dispensed = amount
 WHERE status = 'given' AND quantity_dispensed = 0;
