-- ==========================================
-- 008: How each store closes the day
-- ==========================================
-- Stores run their drawer differently, so these are store settings (the defaults keep 007's behaviour):
--   * drawer_start_mode: 'fixed' starts every day with drawer_starting_cash; 'carry_over' starts with
--     what was left in the drawer at the last close (counted minus the deposit taken out).
--   * day_close_by: 'anyone' on staff can close the day, or only 'admins'.
--   * blind_close: staff count the drawer without seeing how much should be there (or the day's totals);
--     admins always see everything.
-- day_closes.deposit: cash taken out after counting (to the bank or the safe). What stays is the float.

ALTER TABLE store_settings
    ADD COLUMN IF NOT EXISTS drawer_start_mode VARCHAR(20) NOT NULL DEFAULT 'fixed'
        CHECK (drawer_start_mode IN ('fixed', 'carry_over')),
    ADD COLUMN IF NOT EXISTS day_close_by VARCHAR(20) NOT NULL DEFAULT 'anyone'
        CHECK (day_close_by IN ('anyone', 'admins')),
    ADD COLUMN IF NOT EXISTS blind_close BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE day_closes
    ADD COLUMN IF NOT EXISTS deposit DECIMAL(10, 2) NOT NULL DEFAULT 0 CHECK (deposit >= 0);
