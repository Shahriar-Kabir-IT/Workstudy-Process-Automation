-- ============================================================
--  005 — record the client IP on each audit event (for the Audit Trail)
-- ============================================================
ALTER TABLE audit_log ADD COLUMN IF NOT EXISTS ip text;
CREATE INDEX IF NOT EXISTS ix_audit_at ON audit_log (at DESC);
