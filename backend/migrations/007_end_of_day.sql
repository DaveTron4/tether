-- ==========================================
-- 007: End of day (closing the register)
-- ==========================================
-- The day report itself is worked out from sales and bill payments; nothing new is needed for it.
-- This adds:
--   * day_closes: the cash count at closing for each business day (in the store's time zone), with a
--     snapshot of the day's totals as they were when it was closed (a payment voided later doesn't
--     silently change a closed day).
--   * store_settings.drawer_starting_cash: the cash left in the drawer to start each day (the float).

ALTER TABLE store_settings
    ADD COLUMN IF NOT EXISTS drawer_starting_cash DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (drawer_starting_cash >= 0);

CREATE TABLE IF NOT EXISTS day_closes (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    business_day DATE NOT NULL,
    opening_cash DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
    cash_out DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (cash_out >= 0),  -- paid outs and cash taken to the safe/bank
    expected_cash DECIMAL(10, 2) NOT NULL,
    counted_cash DECIMAL(10, 2) NOT NULL CHECK (counted_cash >= 0),
    over_short DECIMAL(10, 2) NOT NULL,                                -- counted - expected
    note TEXT,
    totals JSONB NOT NULL,                                             -- the day report when it was closed
    closed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    closed_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMP WITH TIME ZONE,
    UNIQUE (tenant_id, business_day)
);
CREATE INDEX IF NOT EXISTS idx_day_closes_tenant_day ON day_closes (tenant_id, business_day DESC);
