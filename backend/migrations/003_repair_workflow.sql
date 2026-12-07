-- 003: Repair ticket workflow
--  * Ticket numbers counted per store (1, 2, 3...) instead of the global id, which jumps and
--    reveals how many tickets other stores have.
--  * A fixed set of statuses, checked by the database.
--  * Who took it in, who is working on it, the device's condition at drop-off, and the promised date.
--  * A history of every status change and payment (repair_ticket_events).
--  * Parts record what they cost the store (unit_cost). Repairs are quoted all-in to the customer,
--    so parts don't add to the price; they come out of inventory and show the job's real profit.
--  * Store profile and repair terms for printed claim slips.

-- ---------- Store settings ----------
ALTER TABLE store_settings
    ADD COLUMN IF NOT EXISTS next_repair_ticket_number INTEGER NOT NULL DEFAULT 1,
    -- Printed on every claim slip (e.g. data loss, unclaimed devices)
    ADD COLUMN IF NOT EXISTS repair_terms TEXT DEFAULT
        'We are not responsible for data loss. Devices not picked up within 30 days of completion may be recycled. Warranty covers the repaired part only and is void if the device shows liquid or physical damage after the repair.';

-- ---------- Repair tickets ----------
ALTER TABLE repair_tickets
    ADD COLUMN IF NOT EXISTS ticket_number INTEGER,
    ADD COLUMN IF NOT EXISTS created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS technician_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
    -- Scratches, cracks, missing buttons... noted at drop-off so the store isn't blamed later
    ADD COLUMN IF NOT EXISTS condition_notes TEXT,
    -- Notes for staff only, never printed
    ADD COLUMN IF NOT EXISTS internal_notes TEXT,
    ADD COLUMN IF NOT EXISTS promised_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS picked_up_at TIMESTAMP WITH TIME ZONE,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- Number existing tickets per store, in the order they were created
UPDATE repair_tickets rt
SET ticket_number = numbered.n
FROM (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY tenant_id ORDER BY created_at, id) AS n
    FROM repair_tickets
) numbered
WHERE rt.id = numbered.id AND rt.ticket_number IS NULL;

UPDATE store_settings s
SET next_repair_ticket_number = COALESCE(
    (SELECT MAX(ticket_number) + 1 FROM repair_tickets rt WHERE rt.tenant_id = s.tenant_id), 1);

ALTER TABLE repair_tickets ALTER COLUMN ticket_number SET NOT NULL;
ALTER TABLE repair_tickets ADD CONSTRAINT repair_tickets_tenant_ticket_number_key UNIQUE (tenant_id, ticket_number);

-- 'Done' is shown to staff as "Ready for pickup"
UPDATE repair_tickets SET status = 'Intake'
WHERE status NOT IN ('Intake', 'In Progress', 'Waiting for Parts', 'Done', 'Picked Up', 'Cancelled');
ALTER TABLE repair_tickets ADD CONSTRAINT repair_tickets_status_check
    CHECK (status IN ('Intake', 'In Progress', 'Waiting for Parts', 'Done', 'Picked Up', 'Cancelled'));

ALTER TABLE repair_tickets ADD CONSTRAINT repair_tickets_amounts_check
    CHECK (charge_amount >= 0 AND amount_paid >= 0 AND amount_paid <= charge_amount);

CREATE INDEX IF NOT EXISTS idx_repair_tickets_tenant_status ON repair_tickets (tenant_id, status);
CREATE INDEX IF NOT EXISTS idx_repair_tickets_tenant_client ON repair_tickets (tenant_id, client_id);

-- ---------- Parts ----------
ALTER TABLE repair_ticket_parts RENAME COLUMN price_charged TO unit_cost;
COMMENT ON COLUMN repair_ticket_parts.unit_cost IS 'What one unit cost the store when it was used (products.cost at the time)';
ALTER TABLE repair_ticket_parts ALTER COLUMN unit_cost SET DEFAULT 0;
ALTER TABLE repair_ticket_parts ADD COLUMN IF NOT EXISTS added_by INTEGER REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE repair_ticket_parts ADD COLUMN IF NOT EXISTS created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE repair_ticket_parts ADD CONSTRAINT repair_ticket_parts_quantity_check CHECK (quantity > 0);

-- ---------- History ----------
CREATE TABLE IF NOT EXISTS repair_ticket_events (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    ticket_id INTEGER NOT NULL REFERENCES repair_tickets(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,

    -- 'created', 'status', 'payment', 'part_added', 'part_removed', 'updated'
    event_type VARCHAR(30) NOT NULL,
    from_status VARCHAR(20),
    to_status VARCHAR(20),
    note TEXT,

    created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_repair_ticket_events_ticket ON repair_ticket_events (ticket_id);

-- ---------- Balance view ----------
-- Cancelled tickets don't count towards what a customer owes
CREATE OR REPLACE VIEW client_balance_due AS
SELECT
    c.id AS client_id,
    c.tenant_id,
    COALESCE(repairs.unpaid_repairs, 0) AS repair_balance,
    COALESCE(subs.overdue_subs, 0) AS subscription_balance,
    COALESCE(repairs.unpaid_repairs, 0) + COALESCE(subs.overdue_subs, 0) AS total_balance_due
FROM clients c
LEFT JOIN (
    SELECT client_id, tenant_id, SUM(charge_amount - amount_paid) AS unpaid_repairs
    FROM repair_tickets
    WHERE charge_amount > amount_paid AND status <> 'Cancelled'
    GROUP BY client_id, tenant_id
) repairs ON repairs.client_id = c.id AND repairs.tenant_id = c.tenant_id
LEFT JOIN (
    SELECT client_id, tenant_id, SUM(plan_amount) AS overdue_subs
    FROM subscriptions
    WHERE status = 'Overdue'
    GROUP BY client_id, tenant_id
) subs ON subs.client_id = c.id AND subs.tenant_id = c.tenant_id;
