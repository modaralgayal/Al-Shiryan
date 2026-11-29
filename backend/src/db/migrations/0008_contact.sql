-- ============================================================================
-- Public contact form submissions (0008_contact)
-- ADDITIVE only — passes the migrator guard.
-- ============================================================================
CREATE TABLE IF NOT EXISTS contact_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  company text,
  email text NOT NULL,
  phone text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_contact_messages_created ON contact_messages (created_at DESC);
