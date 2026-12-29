-- 006: force a password change on first login (and after an admin reset).
-- Default false so existing/seeded accounts are unaffected; set true for
-- accounts handed out with a shared temporary password.
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
