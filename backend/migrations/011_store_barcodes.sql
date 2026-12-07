-- Barcodes the store makes for products that don't come with one, and how it prints labels.
--   * Store barcodes are EAN-13 codes starting with 20: GS1 sets 20-29 aside for codes used only inside
--     a store, so they never match a manufacturer's barcode. (21-29 are avoided because some scales and
--     registers read those as price or weight.) next_store_barcode is the store's own counter.
--   * label_format: the label printer's roll (2" x 1" or 2.25" x 1.25") or Avery 5160 sheets
--     (30 labels on a US Letter page).
ALTER TABLE store_settings
    ADD COLUMN IF NOT EXISTS next_store_barcode BIGINT NOT NULL DEFAULT 1 CHECK (next_store_barcode BETWEEN 1 AND 9999999999),
    ADD COLUMN IF NOT EXISTS label_format VARCHAR(20) NOT NULL DEFAULT 'roll_2x1'
        CHECK (label_format IN ('roll_2x1', 'roll_225x125', 'sheet_5160')),
    ADD COLUMN IF NOT EXISTS label_show_price BOOLEAN NOT NULL DEFAULT TRUE;
