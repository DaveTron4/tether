import type { Response } from 'express';
import type { AuthRequest } from '../models/authRequest.interface.js';
import { pool } from '../config/database.js';

import { recordSale } from '../services/sale.service.js';
import { HttpError, isPositiveInt } from '../utils/httpError.js';

// Controller functions for managing sales

// Create a new Sale (Checkout Process)
// Body: {
//   client_id?: number,
//   payment_method: string,            // must be one of the store's payment methods (store settings)
//   items: Array<{ product_id, quantity } | { repair_ticket_id, amount }>
// }
// Card payments are run on the store's own card terminal; Tether only records the method.
const createSale = async (req: AuthRequest, res: Response) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const { client_id, payment_method, items } = req.body || {};

    if (client_id !== undefined && client_id !== null && !isPositiveInt(client_id)) {
        return res.status(400).json({ error: 'Invalid client_id' });
    }

    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        const sale = await recordSale(db, {
            tenantId: req.user.tenant_id,
            userId: req.user.id,
            clientId: client_id ?? null,
            paymentMethod: payment_method,
            items,
        });
        await db.query('COMMIT');

        // Full receipt for instant printing
        return res.status(201).json({ message: 'Sale completed successfully', sale });
    } catch (err) {
        await db.query('ROLLBACK');
        if (err instanceof HttpError) {
            return res.status(err.status).json({ error: err.message });
        }
        console.error('Sale transaction failed:', err);
        return res.status(500).json({ error: 'Sale could not be completed' });
    } finally {
        db.release();
    }
};

// Get all sales (for reporting)
const getAllSales = async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
        const result = await pool.query(`
            SELECT s.id, s.total_amount, s.payment_method, s.created_at, s.client_id, u.username AS employee
            FROM sales s
            LEFT JOIN users u ON s.user_id = u.id
            WHERE s.tenant_id = $1
            ORDER BY s.created_at DESC
        `, [req.user.tenant_id]);
        res.json(result.rows);
    } catch (err) {
        console.error('Error fetching sales:', err);
        res.status(500).json({ error: 'Server error' });
    }
};

// Get sale details by ID (the receipt view)
const getSaleById = async (req: AuthRequest, res: Response) => {
    try {
        if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
        const { id } = req.params;

        // Get the Header
        const saleRes = await pool.query('SELECT * FROM sales WHERE id = $1 AND tenant_id = $2', [id, req.user.tenant_id]);
        if (saleRes.rows.length === 0) return res.status(404).json({ error: 'Sale not found' });

        // Get the Items (LEFT JOIN: repair payments have no product)
        const itemsRes = await pool.query(`
            SELECT si.product_id, si.repair_ticket_id, si.quantity, si.price_at_sale,
                   COALESCE(p.name, 'Repair ticket #' || si.repair_ticket_id || ' payment') AS description
            FROM sale_items si
            LEFT JOIN products p ON si.product_id = p.id AND p.tenant_id = si.tenant_id
            WHERE si.sale_id = $1 AND si.tenant_id = $2
            ORDER BY si.id
        `, [id, req.user.tenant_id]);

        res.json({ ...saleRes.rows[0], items: itemsRes.rows });
    } catch (err) {
        console.error('Error fetching sale:', err);
        res.status(500).json({ error: 'Server error' });
    }
};

export default {
    createSale,
    getAllSales,
    getSaleById
};
