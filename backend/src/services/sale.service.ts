import type { PoolClient } from 'pg';
import { HttpError, isPositiveInt } from '../utils/httpError.js';
import { toCents, fromCents, formatMoney } from '../utils/money.js';

// ==========================================
// Recording a sale
// ==========================================
// Every money movement at the counter (product sales, repair deposits and repair payments)
// goes through recordSale, so it appears in the sales history and, later, the end-of-day report.
// It runs inside the caller's transaction: the caller does BEGIN/COMMIT/ROLLBACK.

export type SaleItemInput =
  | { product_id: number; quantity: number }
  | { repair_ticket_id: number; amount: number | string };

export type SaleInput = {
  tenantId: string;
  userId: number;
  clientId: number | null;
  paymentMethod: unknown;
  items: unknown[];
};

type ReceiptLine = {
  product_id: number | null;
  repair_ticket_id: number | null;
  description: string;
  quantity: number;
  unit_price_cents: number;
};

// The payment method must be one the store has set up in its settings
export const assertPaymentMethod = async (db: PoolClient, tenantId: string, method: unknown): Promise<string> => {
  const settingsRes = await db.query('SELECT payment_methods FROM store_settings WHERE tenant_id = $1', [tenantId]);
  const allowed: string[] = settingsRes.rows[0]?.payment_methods ?? ['Cash', 'Card'];
  if (typeof method !== 'string' || !allowed.includes(method)) {
    throw new HttpError(400, `Payment method must be one of: ${allowed.join(', ')}`);
  }
  return method;
};

// A product line: the price and name always come from the database, never from the browser.
const addProductLine = async (db: PoolClient, tenantId: string, item: any): Promise<ReceiptLine> => {
  if (!isPositiveInt(item.product_id)) throw new HttpError(400, 'Each product line needs a valid product_id');
  if (!isPositiveInt(item.quantity)) throw new HttpError(400, 'Quantity must be a whole number greater than 0');

  // FOR UPDATE locks the row so two checkouts can't sell the same last item
  const productRes = await db.query(
    'SELECT id, name, price, stock_quantity FROM products WHERE id = $1 AND tenant_id = $2 FOR UPDATE',
    [item.product_id, tenantId]
  );
  const product = productRes.rows[0];
  if (!product) throw new HttpError(404, `Product ${item.product_id} not found`);
  if (product.stock_quantity < item.quantity) {
    throw new HttpError(409, `Not enough stock for "${product.name}" (${product.stock_quantity} left)`);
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
const addRepairPaymentLine = async (
  db: PoolClient,
  tenantId: string,
  userId: number,
  item: any,
  clientId: number | null
): Promise<ReceiptLine> => {
  if (!isPositiveInt(item.repair_ticket_id)) throw new HttpError(400, 'Each repair payment needs a valid repair_ticket_id');
  const amountCents = toCents(item.amount);
  if (!Number.isFinite(amountCents) || amountCents <= 0) throw new HttpError(400, 'Repair payment amount must be greater than 0');

  const ticketRes = await db.query(
    `SELECT id, ticket_number, client_id, status, charge_amount, amount_paid
     FROM repair_tickets WHERE id = $1 AND tenant_id = $2 FOR UPDATE`,
    [item.repair_ticket_id, tenantId]
  );
  const ticket = ticketRes.rows[0];
  if (!ticket) throw new HttpError(404, `Repair ticket ${item.repair_ticket_id} not found`);
  if (ticket.status === 'Cancelled') throw new HttpError(400, `Repair ticket #${ticket.ticket_number} is cancelled`);
  if (clientId !== null && ticket.client_id !== clientId) {
    throw new HttpError(400, `Repair ticket #${ticket.ticket_number} belongs to a different customer`);
  }

  const balanceCents = toCents(ticket.charge_amount) - toCents(ticket.amount_paid);
  if (amountCents > balanceCents) {
    throw new HttpError(400, `Payment is more than the ${formatMoney(balanceCents)} left to pay on repair ticket #${ticket.ticket_number}`);
  }

  await db.query(
    'UPDATE repair_tickets SET amount_paid = amount_paid + $1, updated_at = NOW() WHERE id = $2 AND tenant_id = $3',
    [fromCents(amountCents), ticket.id, tenantId]
  );
  await db.query(
    `INSERT INTO repair_ticket_events (tenant_id, ticket_id, user_id, event_type, note)
     VALUES ($1, $2, $3, 'payment', $4)`,
    [tenantId, ticket.id, userId, `Paid ${formatMoney(amountCents)}`]
  );

  return {
    product_id: null,
    repair_ticket_id: ticket.id,
    description: `Repair ticket #${ticket.ticket_number} payment`,
    quantity: 1,
    unit_price_cents: amountCents,
  };
};

export const recordSale = async (db: PoolClient, input: SaleInput) => {
  const { tenantId, userId, clientId, items } = input;

  if (!Array.isArray(items) || items.length === 0) throw new HttpError(400, 'A sale needs at least one item');
  if (items.length > 200) throw new HttpError(400, 'Too many items in one sale');

  const paymentMethod = await assertPaymentMethod(db, tenantId, input.paymentMethod);

  // Customer (optional) must belong to this store
  if (clientId !== null) {
    const clientRes = await db.query('SELECT id FROM clients WHERE id = $1 AND tenant_id = $2', [clientId, tenantId]);
    if (clientRes.rows.length === 0) throw new HttpError(404, 'Client not found');
  }

  // Price every line from the database
  const lines: ReceiptLine[] = [];
  for (const item of items as any[]) {
    if (item?.product_id !== undefined) {
      lines.push(await addProductLine(db, tenantId, item));
    } else if (item?.repair_ticket_id !== undefined) {
      lines.push(await addRepairPaymentLine(db, tenantId, userId, item, clientId));
    } else {
      throw new HttpError(400, 'Each item needs a product_id or a repair_ticket_id');
    }
  }

  // TODO (MVP step 4, checkout): apply the store's tax rate to taxable lines.
  const totalCents = lines.reduce((sum, l) => sum + l.unit_price_cents * l.quantity, 0);

  // The employee is whoever is logged in, never a value from the request
  const saleRes = await db.query(
    `INSERT INTO sales (tenant_id, user_id, client_id, total_amount, payment_method)
     VALUES ($1, $2, $3, $4, $5)
     RETURNING id, created_at`,
    [tenantId, userId, clientId, fromCents(totalCents), paymentMethod]
  );
  const sale = saleRes.rows[0];

  for (const line of lines) {
    await db.query(
      `INSERT INTO sale_items (tenant_id, sale_id, product_id, repair_ticket_id, quantity, price_at_sale)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [tenantId, sale.id, line.product_id, line.repair_ticket_id, line.quantity, fromCents(line.unit_price_cents)]
    );
  }

  return {
    id: sale.id as number,
    created_at: sale.created_at as string,
    total_amount: fromCents(totalCents),
    payment_method: paymentMethod,
    client_id: clientId,
    items: lines.map((l) => ({
      product_id: l.product_id,
      repair_ticket_id: l.repair_ticket_id,
      description: l.description,
      quantity: l.quantity,
      price: fromCents(l.unit_price_cents),
      total: fromCents(l.unit_price_cents * l.quantity),
    })),
  };
};
