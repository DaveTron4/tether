import type { Response } from 'express';
import type { PoolClient } from 'pg';
import type { AuthRequest } from '../models/authRequest.interface.js';
import { pool } from '../config/database.js';

// Controller functions for managing sales

// A problem with the request itself (bad item, not enough stock...): rolled back and shown to the user.
class SaleError extends Error {
    constructor(public status: number, message: string) {
        super(message);
    }
}

// Money is handled in whole cents so totals never pick up floating-point errors (0.1 + 0.2).
const toCents = (value: string | number) => Math.round(Number(value) * 100);
const fromCents = (cents: number) => Number((cents / 100).toFixed(2));

const isPositiveInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;

type ReceiptLine = {
    product_id: number | null;
    repair_ticket_id: number | null;
    description: string;
    quantity: number;
    unit_price_cents: number;
};

// A product line: the price and name always come from the database, never from the browser.
const addProductLine = async (db: PoolClient, tenantId: string, item: any): Promise<ReceiptLine> => {
    if (!isPositiveInt(item.product_id)) throw new SaleError(400, 'Each product line needs a valid product_id');
    if (!isPositiveInt(item.quantity)) throw new SaleError(400, 'Quantity must be a whole number greater than 0');

    // FOR UPDATE locks the row so two checkouts can't sell the same last item
    const productRes = await db.query(
        'SELECT id, name, price, stock_quantity FROM products WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
        [item.product_id, tenantId]
    );
    const product = productRes.rows[0];
    if (!product) throw new SaleError(404, `Product ${item.product_id} not found`);
    if (product.stock_quantity < item.quantity) {
        throw new SaleError(409, `Not enough stock for "${product.name}" (${product.stock_quantity} left)`);
    }

    await db.query(
        'UPDATE products SET stock_quantity = stock_quantity - $1 WHERE id = $2 AND tenant_id = $3',
        [item.quantity, product.id, tenantId]
    );

    return {
        product_id: product.id,
        repair_ticket_id: null,
        description: product.name,
        quantity: item.quantity,
        unit_price_cents: toCents(product.price),
    };
};

// A repair payment line: pays some or all of the ticket's remaining balance.
const addRepairPaymentLine = async (db: PoolClient, tenantId: string, item: any, clientId: number | null): Promise<ReceiptLine> => {
    if (!isPositiveInt(item.repair_ticket_id)) throw new SaleError(400, 'Each repair payment needs a valid repair_ticket_id');
    const amountCents = toCents(item.amount);
    if (!Number.isFinite(amountCents) || amountCents <= 0) throw new SaleError(400, 'Repair payment amount must be greater than 0');

    const ticketRes = await db.query(
        'SELECT id, client_id, charge_amount, amount_paid FROM repair_tickets WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
        [item.repair_ticket_id, tenantId]
    );
    const ticket = ticketRes.rows[0];
    if (!ticket) throw new SaleError(404, `Repair ticket ${item.repair_ticket_id} not found`);
    if (clientId !== null && ticket.client_id !== clientId) {
        throw new SaleError(400, `Repair ticket ${ticket.id} belongs to a different customer`);
    }

    const balanceCents = toCents(ticket.charge_amount) - toCents(ticket.amount_paid);
    if (amountCents > balanceCents) {
        throw new SaleError(400, `Payment is more than the $${fromCents(balanceCents).toFixed(2)} left to pay on repair ticket ${ticket.id}`);
    }

    await db.query(
        'UPDATE repair_tickets SET amount_paid = amount_paid + $1 WHERE id = $2 AND tenant_id = $3',
        [fromCents(amountCents), ticket.id, tenantId]
    );

    return {
        product_id: null,
        repair_ticket_id: ticket.id,
        description: `Repair ticket #${ticket.id} payment`,
        quantity: 1,
        unit_price_cents: amountCents,
    };
};

// Create a new Sale (Checkout Process)
// Body: {
//   client_id?: number,
//   payment_method: string,            // must be one of the store's payment methods (store settings)
//   items: Array<{ product_id, quantity } | { repair_ticket_id, amount }>
// }
// Card payments are run on the store's own card terminal; Tether only records the method.
const createSale = async (req: AuthRequest, res: Response) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const tenantId = req.user.tenant_id;
    const { client_id, payment_method, items } = req.body || {};

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'A sale needs at least one item' });
    }
    if (items.length > 200) {
        return res.status(400).json({ error: 'Too many items in one sale' });
    }
    if (client_id !== undefined && client_id !== null && !isPositiveInt(client_id)) {
        return res.status(400).json({ error: 'Invalid client_id' });
    }

    const db = await pool.connect();
    try {
        await db.query('BEGIN');

        // Payment method must be one the store has set up
        const settingsRes = await db.query('SELECT payment_methods FROM store_settings WHERE tenant_id = $1', [tenantId]);
        const allowedMethods: string[] = settingsRes.rows[0]?.payment_methods ?? ['Cash', 'Card'];
        if (typeof payment_method !== 'string' || !allowedMethods.includes(payment_method)) {
            throw new SaleError(400, `Payment method must be one of: ${allowedMethods.join(', ')}`);
        }

        // Customer (optional) must belong to this store
        const clientId: number | null = client_id ?? null;
        if (clientId !== null) {
            const clientRes = await db.query('SELECT id FROM clients WHERE id = $1 AND tenant_id = $2', [clientId, tenantId]);
            if (clientRes.rows.length === 0) throw new SaleError(404, 'Client not found');
        }

        // Price every line from the database
        const lines: ReceiptLine[] = [];
        for (const item of items) {
            if (item?.product_id !== undefined) {
                lines.push(await addProductLine(db, tenantId, item));
            } else if (item?.repair_ticket_id !== undefined) {
                lines.push(await addRepairPaymentLine(db, tenantId, item, clientId));
            } else {
                throw new SaleError(400, 'Each item needs a product_id or a repair_ticket_id');
            }
        }

        // TODO (MVP step 4, checkout): apply the store's tax rate to taxable lines.
        const totalCents = lines.reduce((sum, l) => sum + l.unit_price_cents * l.quantity, 0);

        // The employee is whoever is logged in, never a value from the request
        const saleRes = await db.query(
            `INSERT INTO sales (tenant_id, user_id, client_id, total_amount, payment_method)
             VALUES ($1, $2, $3, $4, $5)
             RETURNING id, created_at`,
            [tenantId, req.user.id, clientId, fromCents(totalCents), payment_method]
        );
        const sale = saleRes.rows[0];

        for (const line of lines) {
            await db.query(
                `INSERT INTO sale_items (tenant_id, sale_id, product_id, repair_ticket_id, quantity, price_at_sale)
                 VALUES ($1, $2, $3, $4, $5, $6)`,
                [tenantId, sale.id, line.product_id, line.repair_ticket_id, line.quantity, fromCents(line.unit_price_cents)]
            );
        }

        await db.query('COMMIT');

        // Full receipt for instant printing
        return res.status(201).json({
            message: 'Sale completed successfully',
            sale: {
                id: sale.id,
                created_at: sale.created_at,
                total_amount: fromCents(totalCents),
                payment_method,
                client_id: clientId,
                items: lines.map((l) => ({
                    product_id: l.product_id,
                    repair_ticket_id: l.repair_ticket_id,
                    description: l.description,
                    quantity: l.quantity,
                    price: fromCents(l.unit_price_cents),
                    total: fromCents(l.unit_price_cents * l.quantity),
                })),
            },
        });
    } catch (err) {
        await db.query('ROLLBACK');
        if (err instanceof SaleError) {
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
