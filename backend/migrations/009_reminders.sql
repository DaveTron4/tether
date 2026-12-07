-- 009: Customer reminders (email first)
--  * clients: consent to get reminders, recorded when and how. Text (SMS) consent is recorded now so it is
--    ready when texting is added; only email is sent today.
--  * store_settings: each store chooses which reminders go out, when, and what they say.
--  * notifications: every reminder sent (or that failed). A reminder is claimed in this table before it is
--    sent, and the unique key stops the same customer getting the same message twice.

-- ---------- Consent ----------
ALTER TABLE clients
    ADD COLUMN IF NOT EXISTS email_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS email_opt_in_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS sms_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS sms_opt_in_at TIMESTAMP WITH TIME ZONE,
    -- 'store' (staff asked the customer) or 'unsubscribe_link' (the customer opted out from an email)
    ADD COLUMN IF NOT EXISTS consent_source VARCHAR(30);

-- ---------- Store preferences ----------
ALTER TABLE store_settings
    ADD COLUMN IF NOT EXISTS reminders_enabled BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS reminder_bill_due BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS reminder_bill_due_days INTEGER NOT NULL DEFAULT 2
        CHECK (reminder_bill_due_days BETWEEN 0 AND 14),
    ADD COLUMN IF NOT EXISTS reminder_bill_overdue BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS reminder_bill_overdue_days INTEGER NOT NULL DEFAULT 1
        CHECK (reminder_bill_overdue_days BETWEEN 1 AND 30),
    ADD COLUMN IF NOT EXISTS reminder_repair_ready BOOLEAN NOT NULL DEFAULT TRUE,
    -- Reminders only go out between these hours, in the store's time zone (24h clock)
    ADD COLUMN IF NOT EXISTS reminder_send_from INTEGER NOT NULL DEFAULT 9 CHECK (reminder_send_from BETWEEN 0 AND 23),
    ADD COLUMN IF NOT EXISTS reminder_send_until INTEGER NOT NULL DEFAULT 20 CHECK (reminder_send_until BETWEEN 1 AND 24),
    -- Where customer replies go (defaults to the store's contact email)
    ADD COLUMN IF NOT EXISTS reminder_reply_to VARCHAR(100),
    -- The store's own wording, per kind: {"bill_due": {"subject": "...", "body": "..."}}. Empty = the default text.
    ADD COLUMN IF NOT EXISTS reminder_templates JSONB NOT NULL DEFAULT '{}'::jsonb;

-- ---------- Sent reminders ----------
CREATE TABLE IF NOT EXISTS notifications (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    channel VARCHAR(10) NOT NULL DEFAULT 'email' CHECK (channel IN ('email', 'sms')),
    kind VARCHAR(30) NOT NULL CHECK (kind IN ('bill_due', 'bill_overdue', 'repair_ready', 'test')),
    -- What it is about: a carrier account (subscriptions.id) or a repair ticket
    subscription_id INTEGER REFERENCES subscriptions(id) ON DELETE SET NULL,
    repair_ticket_id INTEGER REFERENCES repair_tickets(id) ON DELETE SET NULL,
    -- Which occurrence: the bill's due date, or when the repair became ready. One message per occurrence.
    dedupe_key VARCHAR(100) NOT NULL,
    recipient VARCHAR(100) NOT NULL,
    subject VARCHAR(255) NOT NULL,
    body TEXT NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'sending' CHECK (status IN ('sending', 'sent', 'failed')),
    error TEXT,
    attempts INTEGER NOT NULL DEFAULT 0,
    sent_by INTEGER REFERENCES users(id) ON DELETE SET NULL,   -- NULL = sent automatically
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sent_at TIMESTAMP WITH TIME ZONE
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_notifications_once ON notifications (tenant_id, channel, kind, dedupe_key);
CREATE INDEX IF NOT EXISTS idx_notifications_tenant_created ON notifications (tenant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_client ON notifications (client_id);
