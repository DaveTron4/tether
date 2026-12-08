-- 010: Each store's colors
-- Three colors the whole app uses: primary (buttons, links, the current page), accent (highlights what
-- needs attention, always with dark text) and alert (overdue, short, errors). Light or dark mode is each
-- person's own choice, saved in their browser.
ALTER TABLE store_settings
    ADD COLUMN IF NOT EXISTS brand_primary VARCHAR(7) NOT NULL DEFAULT '#1E8BF0' CHECK (brand_primary ~ '^#[0-9A-Fa-f]{6}$'),
    ADD COLUMN IF NOT EXISTS brand_accent VARCHAR(7) NOT NULL DEFAULT '#DEF01D' CHECK (brand_accent ~ '^#[0-9A-Fa-f]{6}$'),
    ADD COLUMN IF NOT EXISTS brand_alert VARCHAR(7) NOT NULL DEFAULT '#F0281D' CHECK (brand_alert ~ '^#[0-9A-Fa-f]{6}$');
