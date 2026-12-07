import type { Response } from 'express';
import type { AuthRequest } from '../models/authRequest.interface.js';
import { pool } from '../config/database.js';

// ==========================================
// Store settings
// ==========================================
// Per-store configuration. Each store chooses how it works; defaults live in the migration.

export const MODULE_KEYS = ['repairs', 'bill_payments', 'serialized_inventory', 'trade_ins'] as const;

const SETTINGS_COLUMNS = 'receipt_paper_width_mm, receipt_footer, payment_methods, enabled_modules, updated_at';

// GET /api/settings — any logged-in user (checkout and receipts need these)
const getSettings = async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

        const result = await pool.query(
            `SELECT ${SETTINGS_COLUMNS} FROM store_settings WHERE tenant_id = $1`,
            [req.user.tenant_id]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Store settings not found' });

        res.json(result.rows[0]);
    } catch (err) {
        console.error('Error fetching store settings:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

// Returns an error message, or null if the update is valid
const validateSettings = (body: any): string | null => {
    const { receipt_paper_width_mm, receipt_footer, payment_methods, enabled_modules } = body;

    if (receipt_paper_width_mm !== undefined && ![58, 80].includes(receipt_paper_width_mm)) {
        return 'receipt_paper_width_mm must be 58 or 80';
    }
    if (receipt_footer !== undefined && receipt_footer !== null &&
        (typeof receipt_footer !== 'string' || receipt_footer.length > 500)) {
        return 'receipt_footer must be text of at most 500 characters';
    }
    if (payment_methods !== undefined) {
        if (!Array.isArray(payment_methods) || payment_methods.length === 0 || payment_methods.length > 20) {
            return 'payment_methods must be a list of 1 to 20 names';
        }
        const names = payment_methods.map((m: unknown) => (typeof m === 'string' ? m.trim() : ''));
        if (names.some((n: string) => n.length === 0 || n.length > 50)) return 'Each payment method needs a name (max 50 characters)';
        if (new Set(names).size !== names.length) return 'Payment methods must not repeat';
    }
    if (enabled_modules !== undefined) {
        if (typeof enabled_modules !== 'object' || enabled_modules === null || Array.isArray(enabled_modules)) {
            return 'enabled_modules must be an object';
        }
        for (const [key, value] of Object.entries(enabled_modules)) {
            if (!(MODULE_KEYS as readonly string[]).includes(key)) return `Unknown module "${key}"`;
            if (typeof value !== 'boolean') return `Module "${key}" must be true or false`;
        }
    }
    return null;
};

// PUT /api/settings — admins only. Send only the fields to change.
const updateSettings = async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user) return res.status(401).json({ error: 'Unauthorized' });

        const error = validateSettings(req.body || {});
        if (error) return res.status(400).json({ error });

        const { receipt_paper_width_mm, receipt_footer, payment_methods, enabled_modules } = req.body;

        const result = await pool.query(
            `UPDATE store_settings SET
                receipt_paper_width_mm = COALESCE($1, receipt_paper_width_mm),
                receipt_footer = CASE WHEN $2::boolean THEN $3 ELSE receipt_footer END,
                payment_methods = COALESCE($4::jsonb, payment_methods),
                -- merged, so changing one module leaves the others as they were
                enabled_modules = enabled_modules || COALESCE($5::jsonb, '{}'::jsonb),
                updated_at = CURRENT_TIMESTAMP
             WHERE tenant_id = $6
             RETURNING ${SETTINGS_COLUMNS}`,
            [
                receipt_paper_width_mm ?? null,
                receipt_footer !== undefined,
                receipt_footer ?? null,
                payment_methods ? JSON.stringify(payment_methods.map((m: string) => m.trim())) : null,
                enabled_modules ? JSON.stringify(enabled_modules) : null,
                req.user.tenant_id,
            ]
        );
        if (result.rows.length === 0) return res.status(404).json({ error: 'Store settings not found' });

        res.json(result.rows[0]);
    } catch (err) {
        console.error('Error updating store settings:', err);
        res.status(500).json({ error: 'Internal Server Error' });
    }
};

export default { getSettings, updateSettings };
