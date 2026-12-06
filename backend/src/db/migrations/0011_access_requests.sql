-- ============================================================================
-- 0011_access_requests: "Request access" submissions, reviewed by an admin.
-- ADDITIVE only. Passes the migrator guard.
-- ============================================================================
CREATE TABLE IF NOT EXISTS access_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  company text,
  email text NOT NULL,
  phone text,
  role role NOT NULL,
  professional_id text NOT NULL,
  message text,
  status text NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  reviewed_at timestamptz,
  reviewed_by uuid
);

CREATE INDEX IF NOT EXISTS ix_access_requests_status_created
  ON access_requests (status, created_at DESC);
