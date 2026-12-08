-- 004: Carrier bill payments
-- The store takes the customer's money, pays the carrier (on the carrier's dealer site or through a
-- payment service that covers several carriers) and later receives a commission from the carrier.
--
--  * carriers: each store's own list, with how the carrier pays it commission.
--  * bill_payment_services: where the store sends the payment (dealer site, multi-carrier service...).
--  * subscriptions (a customer's carrier account) gain the carrier link, account number and an encrypted PIN.
--  * payment_history becomes the bill payment record: who paid what, for which account, how, the carrier
--    confirmation number, the store's fee and the commission expected. Voided payments are kept, not deleted.
--  * store_settings: time zone (for "today", due dates and reports), receipt note, due-soon window.

-- ---------- Store settings ----------
ALTER TABLE store_settings
    ADD COLUMN IF NOT EXISTS timezone VARCHAR(64) NOT NULL DEFAULT 'America/New_York',
    ADD COLUMN IF NOT EXISTS bill_receipt_note TEXT
        DEFAULT 'Keep this receipt. Payments can take up to 24 hours to post to your account.',
    ADD COLUMN IF NOT EXISTS bill_due_soon_days INTEGER NOT NULL DEFAULT 3
        CHECK (bill_due_soon_days BETWEEN 0 AND 14),
    ADD COLUMN IF NOT EXISTS next_bill_receipt_number INTEGER NOT NULL DEFAULT 1;

-- ---------- Carriers ----------
CREATE TABLE IF NOT EXISTS carriers (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    service_type VARCHAR(20) NOT NULL DEFAULT 'Phone',      -- Phone, Internet, TV, Other

    -- What the carrier pays the store for each payment
    commission_type VARCHAR(10) NOT NULL DEFAULT 'percent'
        CHECK (commission_type IN ('percent', 'flat', 'none')),
    commission_value DECIMAL(10, 2) NOT NULL DEFAULT 0
        CHECK (commission_value >= 0 AND (commission_type <> 'percent' OR commission_value <= 100)),

    -- What the store charges the customer on top of the bill (0 = no fee). Can be changed per payment.
    customer_fee DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (customer_fee >= 0),

    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_carriers_tenant_name ON carriers (tenant_id, LOWER(name));

-- ---------- Where payments are sent ----------
CREATE TABLE IF NOT EXISTS bill_payment_services (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_bill_services_tenant_name ON bill_payment_services (tenant_id, LOWER(name));

-- Every store starts with the carrier's own dealer site
INSERT INTO bill_payment_services (tenant_id, name)
SELECT id, 'Carrier dealer site' FROM tenants
ON CONFLICT DO NOTHING;

CREATE OR REPLACE FUNCTION create_default_store_settings() RETURNS TRIGGER AS $$
BEGIN
    INSERT INTO store_settings (tenant_id) VALUES (NEW.id) ON CONFLICT (tenant_id) DO NOTHING;
    INSERT INTO bill_payment_services (tenant_id, name) VALUES (NEW.id, 'Carrier dealer site') ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------- Customer carrier accounts ----------
ALTER TABLE subscriptions
    ADD COLUMN IF NOT EXISTS carrier_id INTEGER REFERENCES carriers(id) ON DELETE RESTRICT,
    ADD COLUMN IF NOT EXISTS account_number VARCHAR(50),       -- phone number on the account, or account number
    ADD COLUMN IF NOT EXISTS account_name VARCHAR(100),        -- name on the account, if not the customer
    ADD COLUMN IF NOT EXISTS account_pin TEXT,                 -- encrypted by the app
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- Existing accounts: one carrier per distinct name in each store
INSERT INTO carriers (tenant_id, name, service_type)
SELECT DISTINCT ON (tenant_id, LOWER(TRIM(carrier))) tenant_id, TRIM(carrier),
       CASE WHEN service_type = 'WiFi' THEN 'Internet' ELSE 'Phone' END
FROM subscriptions
WHERE TRIM(COALESCE(carrier, '')) <> ''
ORDER BY tenant_id, LOWER(TRIM(carrier)), id
ON CONFLICT DO NOTHING;

UPDATE subscriptions s SET carrier_id = c.id
FROM carriers c
WHERE c.tenant_id = s.tenant_id AND LOWER(c.name) = LOWER(TRIM(s.carrier)) AND s.carrier_id IS NULL;

UPDATE subscriptions s SET account_number = regexp_replace(c.phone_number, '\D', '', 'g')
FROM clients c
WHERE c.id = s.client_id AND s.account_number IS NULL AND s.service_type = 'Phone' AND c.phone_number IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant_account ON subscriptions (tenant_id, account_number);
CREATE INDEX IF NOT EXISTS idx_subscriptions_tenant_client ON subscriptions (tenant_id, client_id);

-- ---------- Bill payments ----------
ALTER TABLE payment_history ALTER COLUMN subscription_id DROP NOT NULL;   -- walk-ins can pay without a saved account
ALTER TABLE payment_history DROP CONSTRAINT IF EXISTS payment_history_subscription_id_fkey;
ALTER TABLE payment_history ADD CONSTRAINT payment_history_subscription_id_fkey
    FOREIGN KEY (subscription_id) REFERENCES subscriptions(id) ON DELETE SET NULL;   -- payments outlive accounts

ALTER TABLE payment_history
    ADD COLUMN IF NOT EXISTS receipt_number INTEGER,
    ADD COLUMN IF NOT EXISTS client_id INTEGER REFERENCES clients(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS carrier_id INTEGER REFERENCES carriers(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS carrier_name VARCHAR(100),          -- kept as it was at the time of payment
    ADD COLUMN IF NOT EXISTS account_number VARCHAR(50),
    ADD COLUMN IF NOT EXISTS payment_service_id INTEGER REFERENCES bill_payment_services(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS payment_service_name VARCHAR(100),
    ADD COLUMN IF NOT EXISTS customer_fee DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (customer_fee >= 0),
    ADD COLUMN IF NOT EXISTS payment_method VARCHAR(50),        -- how the customer paid the store
    ADD COLUMN IF NOT EXISTS confirmation_number VARCHAR(100),  -- from the carrier / payment service
    ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,  -- expected from the carrier
    ADD COLUMN IF NOT EXISTS user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS paid_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS voided_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS voided_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS void_reason TEXT;

-- Existing payments: fill in from their account
UPDATE payment_history ph SET
    client_id = s.client_id,
    carrier_id = s.carrier_id,
    carrier_name = s.carrier,
    account_number = s.account_number
FROM subscriptions s
WHERE s.id = ph.subscription_id AND ph.carrier_name IS NULL;

UPDATE payment_history SET paid_at = created_at::timestamptz WHERE paid_at IS NULL;
ALTER TABLE payment_history ALTER COLUMN paid_at SET DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE payment_history ALTER COLUMN paid_at SET NOT NULL;

-- Receipt numbers per store (#1, #2, ...)
WITH numbered AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY tenant_id ORDER BY paid_at, id) AS n
    FROM payment_history
)
UPDATE payment_history ph SET receipt_number = numbered.n
FROM numbered WHERE numbered.id = ph.id AND ph.receipt_number IS NULL;

UPDATE store_settings ss SET next_bill_receipt_number = COALESCE(
    (SELECT MAX(receipt_number) + 1 FROM payment_history ph WHERE ph.tenant_id = ss.tenant_id), 1);

ALTER TABLE payment_history ALTER COLUMN receipt_number SET NOT NULL;
ALTER TABLE payment_history DROP CONSTRAINT IF EXISTS uq_payment_history_receipt;
ALTER TABLE payment_history ADD CONSTRAINT uq_payment_history_receipt UNIQUE (tenant_id, receipt_number);

UPDATE payment_history SET status = 'Voided' WHERE status = 'Failed';
ALTER TABLE payment_history DROP CONSTRAINT IF EXISTS payment_history_status_check;
ALTER TABLE payment_history ADD CONSTRAINT payment_history_status_check CHECK (status IN ('Paid', 'Voided'));
ALTER TABLE payment_history DROP CONSTRAINT IF EXISTS payment_history_amount_check;
ALTER TABLE payment_history ADD CONSTRAINT payment_history_amount_check CHECK (amount_paid > 0);

CREATE INDEX IF NOT EXISTS idx_payment_history_tenant_paid_at ON payment_history (tenant_id, paid_at);
CREATE INDEX IF NOT EXISTS idx_payment_history_client ON payment_history (client_id);

-- ---------- Views ----------
-- Carrier bills are owed to the carrier, not the store, so they no longer count as a balance the
-- customer owes the store. (The column stays so existing queries keep working.)
CREATE OR REPLACE VIEW client_balance_due AS
SELECT
    c.id AS client_id,
    c.tenant_id,
    COALESCE(repairs.unpaid_repairs, 0) AS repair_balance,
    0::numeric AS subscription_balance,
    COALESCE(repairs.unpaid_repairs, 0) AS total_balance_due
FROM clients c
LEFT JOIN (
    SELECT client_id, tenant_id, SUM(charge_amount - amount_paid) AS unpaid_repairs
    FROM repair_tickets
    WHERE charge_amount > amount_paid AND status <> 'Cancelled'
    GROUP BY client_id, tenant_id
) repairs ON repairs.client_id = c.id AND repairs.tenant_id = c.tenant_id;

-- Lifetime value counts bill payments the customer made through the store (not voided ones)
CREATE OR REPLACE VIEW client_lifetime_value AS
SELECT
    c.id AS client_id,
    c.tenant_id,
    COALESCE(sales_totals.sales_total, 0)
        + COALESCE(repair_totals.repair_total, 0)
        + COALESCE(payment_totals.subscription_total, 0) AS lifetime_value,
    COALESCE(sales_totals.sales_total, 0) AS sales_total,
    COALESCE(repair_totals.repair_total, 0) AS repair_total,
    COALESCE(payment_totals.subscription_total, 0) AS subscription_total
FROM clients c
LEFT JOIN (
    SELECT client_id, tenant_id, SUM(total_amount) AS sales_total
    FROM sales
    GROUP BY client_id, tenant_id
) sales_totals ON sales_totals.client_id = c.id AND sales_totals.tenant_id = c.tenant_id
LEFT JOIN (
    SELECT client_id, tenant_id, SUM(charge_amount) AS repair_total
    FROM repair_tickets
    WHERE status <> 'Cancelled'
    GROUP BY client_id, tenant_id
) repair_totals ON repair_totals.client_id = c.id AND repair_totals.tenant_id = c.tenant_id
LEFT JOIN (
    SELECT client_id, tenant_id, SUM(amount_paid + customer_fee) AS subscription_total
    FROM payment_history
    WHERE status = 'Paid' AND client_id IS NOT NULL
    GROUP BY client_id, tenant_id
) payment_totals ON payment_totals.client_id = c.id AND payment_totals.tenant_id = c.tenant_id;
