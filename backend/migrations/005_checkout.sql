-- 005: Checkout (point of sale) and phones tracked by IMEI
--  * products: track_imei (each unit is a row in product_units), taxable, archived instead of deleted
--    (old sales still point at them), optional barcode (not every item has one).
--  * product_units: one row per phone/device: IMEI or serial, condition, carrier lock, cost, its own price.
--    For these products stock_quantity is the number of units in stock, kept in step by the app.
--  * sales: receipt number per store, subtotal and tax, refunds linked to the original sale.
--  * sale_items: description and tax kept as they were at the time of sale, the unit sold,
--    the list price (to see discounts) and how much of the line was refunded.

-- ---------- Products ----------
ALTER TABLE products
    ADD COLUMN IF NOT EXISTS track_imei BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_taxable BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE products ALTER COLUMN barcode DROP NOT NULL;
ALTER TABLE products ALTER COLUMN category SET DEFAULT 'Other';
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_price_check;
ALTER TABLE products ADD CONSTRAINT products_price_check CHECK (price >= 0 AND COALESCE(cost, 0) >= 0);
ALTER TABLE products DROP CONSTRAINT IF EXISTS products_stock_check;
ALTER TABLE products ADD CONSTRAINT products_stock_check CHECK (stock_quantity >= 0);
CREATE INDEX IF NOT EXISTS idx_products_tenant_name ON products (tenant_id, LOWER(name));

-- ---------- Phones / devices tracked one by one ----------
CREATE TABLE IF NOT EXISTS product_units (
    id SERIAL PRIMARY KEY,
    tenant_id UUID NOT NULL REFERENCES tenants(id) ON DELETE CASCADE,
    product_id INTEGER NOT NULL REFERENCES products(id) ON DELETE RESTRICT,

    imei VARCHAR(50) NOT NULL,                  -- IMEI, MEID or serial number
    condition VARCHAR(20) NOT NULL DEFAULT 'New',
    carrier_lock VARCHAR(50) NOT NULL DEFAULT 'Unlocked',
    color VARCHAR(50),
    storage VARCHAR(20),
    cost DECIMAL(10, 2) CHECK (cost >= 0),
    price DECIMAL(10, 2) CHECK (price >= 0),    -- this unit's price; empty = the product's price
    notes TEXT,

    status VARCHAR(20) NOT NULL DEFAULT 'in_stock' CHECK (status IN ('in_stock', 'sold', 'removed')),
    sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
    client_device_id INTEGER REFERENCES client_devices(id) ON DELETE SET NULL,
    received_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
    received_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    sold_at TIMESTAMP WITH TIME ZONE,
    removed_reason TEXT
);
-- The same phone can come back later (trade-in, return), so only units not sold must be unique
CREATE UNIQUE INDEX IF NOT EXISTS uq_product_units_imei_active
    ON product_units (tenant_id, imei) WHERE status <> 'sold';
CREATE INDEX IF NOT EXISTS idx_product_units_product ON product_units (product_id, status);
CREATE INDEX IF NOT EXISTS idx_product_units_imei ON product_units (tenant_id, imei);

-- ---------- Sales ----------
-- Stored with a time zone from now on (existing values were written in UTC)
ALTER TABLE sales ALTER COLUMN created_at TYPE TIMESTAMP WITH TIME ZONE USING created_at AT TIME ZONE 'UTC';

ALTER TABLE sales
    ADD COLUMN IF NOT EXISTS receipt_number INTEGER,
    ADD COLUMN IF NOT EXISTS subtotal DECIMAL(10, 2),
    ADD COLUMN IF NOT EXISTS tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS refund_of_sale_id INTEGER REFERENCES sales(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS note TEXT;

ALTER TABLE store_settings ADD COLUMN IF NOT EXISTS next_sale_receipt_number INTEGER NOT NULL DEFAULT 1;

UPDATE sales SET subtotal = total_amount WHERE subtotal IS NULL;
ALTER TABLE sales ALTER COLUMN subtotal SET NOT NULL;

WITH numbered AS (
    SELECT id, ROW_NUMBER() OVER (PARTITION BY tenant_id ORDER BY created_at, id) AS n FROM sales
)
UPDATE sales s SET receipt_number = numbered.n FROM numbered WHERE numbered.id = s.id AND s.receipt_number IS NULL;
UPDATE store_settings ss SET next_sale_receipt_number = COALESCE(
    (SELECT MAX(receipt_number) + 1 FROM sales s WHERE s.tenant_id = ss.tenant_id), 1);
ALTER TABLE sales ALTER COLUMN receipt_number SET NOT NULL;
ALTER TABLE sales DROP CONSTRAINT IF EXISTS uq_sales_receipt;
ALTER TABLE sales ADD CONSTRAINT uq_sales_receipt UNIQUE (tenant_id, receipt_number);
CREATE INDEX IF NOT EXISTS idx_sales_tenant_created ON sales (tenant_id, created_at);

-- ---------- Sale lines ----------
ALTER TABLE sale_items
    ADD COLUMN IF NOT EXISTS description VARCHAR(255),
    ADD COLUMN IF NOT EXISTS product_unit_id INTEGER REFERENCES product_units(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS list_price DECIMAL(10, 2),
    ADD COLUMN IF NOT EXISTS tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS refunded_quantity INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS refund_of_item_id INTEGER REFERENCES sale_items(id) ON DELETE SET NULL;

UPDATE sale_items si SET description = COALESCE(p.name, 'Item')
FROM products p WHERE p.id = si.product_id AND si.description IS NULL;
UPDATE sale_items si SET description = 'Repair ticket #' || rt.ticket_number || ' payment'
FROM repair_tickets rt WHERE rt.id = si.repair_ticket_id AND si.description IS NULL;
UPDATE sale_items SET description = 'Item' WHERE description IS NULL;
ALTER TABLE sale_items ALTER COLUMN description SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sale_items_sale ON sale_items (sale_id);
