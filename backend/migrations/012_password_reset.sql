-- Password reset and turning logins off
--
-- password_changed_at: logins (tokens) issued before this stop working, so a reset or a new password
--                      logs out every other device.
-- disabled_at:         set when an admin turns off someone's login (they left the store). The user and
--                      their history stay; they just can't log in.
ALTER TABLE users
    ADD COLUMN IF NOT EXISTS password_changed_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS disabled_at TIMESTAMPTZ;

-- "Forgot your password?" links sent by email. Only a SHA-256 hash of the token is stored, so a copy of
-- the database can't be used to reset anyone's password. A link works once, for one hour.
CREATE TABLE IF NOT EXISTS password_reset_tokens (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_password_reset_tokens_user ON password_reset_tokens (user_id, created_at DESC);
