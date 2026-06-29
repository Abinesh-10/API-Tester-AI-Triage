-- Schema for the API security scanner.
-- Evidence (request/response) is stored verbatim as JSONB so the dashboard and
-- PDF render exactly what crossed the wire.

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

CREATE TABLE IF NOT EXISTS targets (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name        TEXT NOT NULL,
  base_url    TEXT NOT NULL,
  endpoints   JSONB NOT NULL DEFAULT '[]'::jsonb,
  auth        JSONB,
  idor        JSONB,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS scans (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_id    UUID NOT NULL REFERENCES targets(id) ON DELETE CASCADE,
  status       TEXT NOT NULL DEFAULT 'queued',
  check_log    JSONB NOT NULL DEFAULT '[]'::jsonb,
  started_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  finished_at  TIMESTAMPTZ,
  error        TEXT
);

CREATE TABLE IF NOT EXISTS findings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scan_id       UUID NOT NULL REFERENCES scans(id) ON DELETE CASCADE,
  check_id      TEXT NOT NULL,
  title         TEXT NOT NULL,
  base_severity TEXT NOT NULL,
  endpoint      TEXT NOT NULL,
  detail        TEXT NOT NULL,
  evidence      JSONB NOT NULL,
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Triage is a separate table written only by the triage module. It references
-- findings; it can never create one.
CREATE TABLE IF NOT EXISTS triage (
  finding_id        UUID PRIMARY KEY REFERENCES findings(id) ON DELETE CASCADE,
  severity          TEXT NOT NULL,
  reasoning         TEXT NOT NULL,
  risk_explanation  TEXT NOT NULL,
  remediation       TEXT NOT NULL,
  model             TEXT NOT NULL,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_scans_target ON scans(target_id);
CREATE INDEX IF NOT EXISTS idx_findings_scan ON findings(scan_id);
