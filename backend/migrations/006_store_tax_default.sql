-- New stores start with no sales tax until an admin sets their own rate (Checkout → Setup).
-- Rates differ by state and city, so a built-in 8% would silently overcharge or undercharge.
-- Existing stores keep the rate they have.
ALTER TABLE tenants ALTER COLUMN tax_rate SET DEFAULT 0;
