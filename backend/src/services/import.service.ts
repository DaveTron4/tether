import type { PoolClient } from 'pg';
import { HttpError } from '../utils/httpError.js';
import { optionalText } from '../utils/validate.js';
import { PLAN_FEATURES, normalizeSubscriptionTier } from '../config/plans.js';
import { assignStoreBarcode, productFields } from './product.service.js';
import { createAccount, normalizeAccountNumber } from './billPayment.service.js';

// ==========================================
// Importing a store's existing data from a spreadsheet
// ==========================================
// The browser reads the spreadsheet (CSV, or rows pasted from Excel), lets the admin match its columns to
// these fields, and sends the rows as text. Here each row is checked and saved inside a savepoint, so one
// bad row doesn't stop the others. A dry run does exactly the same work and then rolls it all back: the
// preview shows precisely what the real import will do, row by row.
//
// Already in the store (never duplicated):
//   * products: same barcode, or same name when the row has no barcode. Skipped, or updated if asked
//     (name, price, cost, category, taxable; never stock).
//   * customers: same phone number (last 10 digits) or same email. The existing customer is kept, and a
//     bill-pay account on the row is added to them unless they already have it.

export const MAX_IMPORT_ROWS = 5000;

export type RowResult = { row: number; status: 'new' | 'updated' | 'skipped' | 'error'; message: string };
export type ImportResult = {
    dry_run: boolean;
    counts: { new: number; updated: number; skipped: number; error: number };
    rows: RowResult[];
    /** Carriers named in the file that the store hasn't set up (customers import) */
    unknown_carriers?: string[];
};

type Row = Record<string, unknown>;

// ---------- Reading spreadsheet values ----------

const text = (v: unknown): string => (v === undefined || v === null ? '' : String(v).trim());

/** "$1,299.00", "12.5", "" → number or null. Throws on anything else. */
const money = (v: unknown, field: string): number | null => {
    const t = text(v).replace(/[$,\s]/g, '');
    if (!t) return null;
    const n = Number(t);
    if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `${field} "${text(v)}" isn't an amount`);
    return n;
};

const wholeNumber = (v: unknown, field: string): number | null => {
    const t = text(v).replace(/,/g, '');
    if (!t) return null;
    const n = Number(t);
    if (!Number.isInteger(n) || n < 0) throw new HttpError(400, `${field} "${text(v)}" must be a whole number`);
    return n;
};

const YES = ['yes', 'y', 'true', '1', 'x', 'si', 'sí'];
const NO = ['no', 'n', 'false', '0'];
const yesNo = (v: unknown, field: string): boolean | null => {
    const t = text(v).toLowerCase();
    if (!t) return null;
    if (YES.includes(t)) return true;
    if (NO.includes(t)) return false;
    throw new HttpError(400, `${field} "${text(v)}" should be yes or no`);
};

/** "15", "15th", "the 3rd" → 15 / 3 */
const dueDay = (v: unknown): number | null => {
    const t = text(v);
    if (!t) return null;
    const m = t.match(/^\D*(\d{1,2})(st|nd|rd|th)?$/i);
    const n = m ? Number(m[1]) : NaN;
    if (!(n >= 1 && n <= 31)) throw new HttpError(400, `Due day "${t}" must be a day of the month (1-31)`);
    return n;
};

const phoneKey = (phone: string | null | undefined) => {
    const digits = (phone ?? '').replace(/\D/g, '');
    return digits.length >= 7 ? digits.slice(-10) : null;
};

const CATEGORIES = ['Phone', 'Tablet', 'Case', 'Screen protector', 'Charger', 'Cable', 'Audio', 'Part', 'Accessory', 'Service', 'Other'];
const category = (v: unknown) => {
    const t = text(v);
    if (!t) return 'Other';
    return CATEGORIES.find((c) => c.toLowerCase() === t.toLowerCase() || `${c.toLowerCase()}s` === t.toLowerCase()) ?? t.slice(0, 50);
};

// ---------- Shared ----------

const rowsOrThrow = (body: Record<string, unknown>): Row[] => {
    const rows = body.rows;
    if (!Array.isArray(rows) || rows.length === 0) throw new HttpError(400, 'There are no rows to import');
    if (rows.length > MAX_IMPORT_ROWS) throw new HttpError(400, `Import at most ${MAX_IMPORT_ROWS} rows at a time. Split the file.`);
    if (rows.some((r) => !r || typeof r !== 'object' || Array.isArray(r))) throw new HttpError(400, 'Rows must be objects');
    return rows as Row[];
};

/** How many more the store's plan allows (Infinity when unlimited) */
const roomLeft = async (db: PoolClient, tenantId: string, key: 'maxProducts' | 'maxClients', table: 'products' | 'clients') => {
    const t = await db.query('SELECT subscription_tier FROM tenants WHERE id = $1', [tenantId]);
    const limit = PLAN_FEATURES[normalizeSubscriptionTier(t.rows[0]?.subscription_tier)][key];
    if (limit === -1) return { left: Infinity, limit };
    const c = await db.query(`SELECT COUNT(*)::int AS n FROM ${table} WHERE tenant_id = $1`, [tenantId]);
    return { left: Math.max(0, limit - c.rows[0].n), limit };
};

/** Postgres refused a value (too long, out of range, duplicate...): that row's problem, not the import's */
const isDataError = (err: unknown) => /^2[23]/.test((err as { code?: string })?.code ?? '');

/** Runs each row in its own savepoint; a dry run rolls everything back at the end. */
const runRows = async (
    db: PoolClient,
    rows: Row[],
    dryRun: boolean,
    each: (row: Row, index: number) => Promise<Omit<RowResult, 'row'>>
): Promise<ImportResult> => {
    const results: RowResult[] = [];
    await db.query('SAVEPOINT import_all');
    for (let i = 0; i < rows.length; i++) {
        // Row numbers as the person sees them in the spreadsheet: row 1 is the header
        const rowNumber = i + 2;
        await db.query('SAVEPOINT import_row');
        try {
            results.push({ row: rowNumber, ...(await each(rows[i]!, i)) });
            await db.query('RELEASE SAVEPOINT import_row');
        } catch (err) {
            await db.query('ROLLBACK TO SAVEPOINT import_row');
            await db.query('RELEASE SAVEPOINT import_row');
            if (err instanceof HttpError) results.push({ row: rowNumber, status: 'error', message: err.message });
            else if (isDataError(err)) results.push({ row: rowNumber, status: 'error', message: "A value on this row can't be saved (too long or the wrong kind)" });
            else throw err;
        }
    }
    if (dryRun) await db.query('ROLLBACK TO SAVEPOINT import_all');
    await db.query('RELEASE SAVEPOINT import_all');

    const counts = { new: 0, updated: 0, skipped: 0, error: 0 };
    for (const r of results) counts[r.status]++;
    return { dry_run: dryRun, counts, rows: results };
};

// ---------- Products ----------

/**
 * body: { rows: [{ name, price, barcode, category, cost, stock_quantity, min_stock_level, is_taxable, track_imei }],
 *         update_existing?: boolean, make_barcodes?: boolean, dry_run?: boolean }
 */
export const importProducts = async (db: PoolClient, tenantId: string, body: Record<string, unknown>): Promise<ImportResult> => {
    const rows = rowsOrThrow(body);
    const updateExisting = body.update_existing === true;
    const makeBarcodes = body.make_barcodes !== false;
    const dryRun = body.dry_run !== false;

    // What the store already has, kept up to date as rows are added (so repeats in the file are caught too)
    const existing = await db.query('SELECT id, name, barcode, is_active FROM products WHERE tenant_id = $1', [tenantId]);
    const byBarcode = new Map<string, { id: number; is_active: boolean }>();
    const byName = new Map<string, { id: number; is_active: boolean }>();
    for (const p of existing.rows) {
        if (p.barcode) byBarcode.set(p.barcode, p);
        byName.set(p.name.toLowerCase(), p);
    }
    const room = await roomLeft(db, tenantId, 'maxProducts', 'products');
    let added = 0;

    return runRows(db, rows, dryRun, async (r) => {
        const price = money(r.price, 'Price');
        if (price === null) throw new HttpError(400, 'Price is missing');
        const f = productFields(
            {
                name: text(r.name),
                barcode: text(r.barcode).replace(/\.0+$/, '') || null, // Excel sometimes adds ".0" to numbers
                category: category(r.category),
                price,
                cost: money(r.cost, 'Cost') ?? 0,
                min_stock_level: wholeNumber(r.min_stock_level, 'Low-stock level') ?? 2,
                is_taxable: yesNo(r.is_taxable, 'Taxable') ?? true,
            },
            false
        );
        const trackImei = yesNo(r.track_imei, 'Tracked by IMEI') ?? false;
        const stock = wholeNumber(r.stock_quantity, 'Quantity') ?? 0;
        const name = f.name as string;
        const barcode = f.barcode as string | null;

        const match = (barcode && byBarcode.get(barcode)) || (!barcode ? byName.get(name.toLowerCase()) : undefined);
        if (match) {
            const where = barcode ? `barcode ${barcode}` : 'name';
            if (!updateExisting) return { status: 'skipped', message: `Already in inventory (same ${where})` };
            await db.query(
                `UPDATE products SET name = $3, price = $4, cost = $5, category = $6, is_taxable = $7, updated_at = NOW()
                 WHERE id = $1 AND tenant_id = $2`,
                [match.id, tenantId, name, f.price, f.cost, f.category, f.is_taxable]
            );
            return { status: 'updated', message: `Updated price and details (same ${where}). Stock unchanged.${match.is_active ? '' : ' It is archived.'}` };
        }

        if (added >= room.left) throw new HttpError(400, `Over your plan's limit of ${room.limit} products`);
        const res = await db.query(
            `INSERT INTO products (tenant_id, name, barcode, category, price, cost, min_stock_level, is_taxable,
                                   is_generic, properties, track_imei, stock_quantity)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, false, '{}', $9, $10) RETURNING id`,
            [tenantId, name, barcode, f.category, f.price, f.cost, f.min_stock_level, f.is_taxable, trackImei, trackImei ? 0 : stock]
        );
        const id = res.rows[0].id as number;
        added++;
        let message = trackImei
            ? 'New phone model. Receive each phone by IMEI in Inventory.'
            : `New, ${stock} in stock`;
        let code = barcode;
        if (!barcode && makeBarcodes && !trackImei) {
            code = (await assignStoreBarcode(db, tenantId, id)).barcode;
            message += `, store barcode ${code}`;
        }
        const entry = { id, is_active: true };
        if (code) byBarcode.set(code, entry);
        byName.set(name.toLowerCase(), entry);
        return { status: 'new', message };
    });
};

// ---------- Customers and their bill-pay accounts ----------

/**
 * body: { rows: [{ full_name | first_name + last_name, phone_number, email, zip_code, notes, email_opt_in,
 *                  carrier, account_number, account_name, account_pin, plan_amount, payment_due_day }],
 *         dry_run?: boolean }
 * A customer with several accounts can be on several rows (same phone or email).
 */
export const importCustomers = async (db: PoolClient, tenantId: string, body: Record<string, unknown>): Promise<ImportResult> => {
    const rows = rowsOrThrow(body);
    const dryRun = body.dry_run !== false;

    const existing = await db.query('SELECT id, phone_number, email FROM clients WHERE tenant_id = $1', [tenantId]);
    const byPhone = new Map<string, number>();
    const byEmail = new Map<string, number>();
    const remember = (id: number, phone: string | null, email: string | null) => {
        const key = phoneKey(phone);
        if (key && !byPhone.has(key)) byPhone.set(key, id);
        if (email && !byEmail.has(email.toLowerCase())) byEmail.set(email.toLowerCase(), id);
    };
    for (const c of existing.rows) remember(c.id, c.phone_number, c.email);

    // Bill-pay accounts need the plan's bill pay module
    const tier = await db.query('SELECT subscription_tier FROM tenants WHERE id = $1', [tenantId]);
    const hasBillPay = PLAN_FEATURES[normalizeSubscriptionTier(tier.rows[0]?.subscription_tier)].modules.includes('subscriptions');
    if (!hasBillPay && rows.some((r) => text(r.carrier) || text(r.account_number))) {
        throw new HttpError(403, "Your plan doesn't include bill pay, so carrier accounts can't be imported. Leave those columns out.");
    }

    const carriers = await db.query('SELECT LOWER(name) AS name FROM carriers WHERE tenant_id = $1', [tenantId]);
    const knownCarriers = new Set(carriers.rows.map((c) => c.name as string));
    const unknownCarriers = new Map<string, string>();
    const room = await roomLeft(db, tenantId, 'maxClients', 'clients');
    let added = 0;
    const addedNow = new Set<number>();

    const result = await runRows(db, rows, dryRun, async (r) => {
        const name = text(r.full_name) || [text(r.first_name), text(r.last_name)].filter(Boolean).join(' ');
        if (!name) throw new HttpError(400, 'Name is missing');
        if (name.length > 100) throw new HttpError(400, 'Name is longer than 100 characters');
        const phone = optionalText(text(r.phone_number), 'Phone', 20);
        const emailRaw = text(r.email).toLowerCase();
        if (emailRaw && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailRaw)) throw new HttpError(400, `Email "${emailRaw}" doesn't look right`);
        const email = optionalText(emailRaw, 'Email', 100);
        const optIn = yesNo(r.email_opt_in, 'Email reminders OK') ?? false;

        // The bill-pay account on this row, if any
        const carrierName = text(r.carrier);
        const accountNumber = text(r.account_number);
        const hasAccount = !!(carrierName || accountNumber);
        if (hasAccount && !carrierName) throw new HttpError(400, 'The account has no carrier');
        if (carrierName && !knownCarriers.has(carrierName.toLowerCase())) {
            if (!unknownCarriers.has(carrierName.toLowerCase())) unknownCarriers.set(carrierName.toLowerCase(), carrierName);
            throw new HttpError(400, `${carrierName} isn't in your carriers yet. Add it under Bill pay → Setup, then import again.`);
        }
        const planAmount = money(r.plan_amount, 'Plan amount');
        const day = dueDay(r.payment_due_day);

        let clientId = (phoneKey(phone) && byPhone.get(phoneKey(phone)!)) || (email && byEmail.get(email)) || null;
        const isNew = !clientId;
        if (!clientId) {
            if (added >= room.left) throw new HttpError(400, `Over your plan's limit of ${room.limit} customers`);
            const ins = await db.query(
                `INSERT INTO clients (tenant_id, full_name, phone_number, email, zip_code, notes, status,
                                      email_opt_in, email_opt_in_at, consent_source)
                 VALUES ($1, $2, $3, $4, $5, $6, 'Active', $7, CASE WHEN $7 THEN NOW() END, CASE WHEN $7 THEN 'import' END)
                 RETURNING id`,
                [tenantId, name, phone, email, optionalText(text(r.zip_code), 'ZIP', 10), optionalText(text(r.notes), 'Notes', 2000) ?? '', optIn]
            );
            clientId = ins.rows[0].id as number;
            added++;
            addedNow.add(clientId);
            remember(clientId, phone, email);
        }

        if (!hasAccount) {
            if (isNew) return { status: 'new', message: 'New customer' };
            return { status: 'skipped', message: addedNow.has(clientId) ? 'Same customer as an earlier row' : 'Customer already here (same phone or email)' };
        }

        // Skip an account the customer already has (same carrier and number)
        const number = accountNumber ? normalizeAccountNumber(accountNumber) : null;
        const dup = await db.query(
            `SELECT 1 FROM subscriptions s JOIN carriers c ON c.id = s.carrier_id
             WHERE s.tenant_id = $1 AND s.client_id = $2 AND LOWER(c.name) = LOWER($3)
               AND COALESCE(s.account_number, '') = COALESCE($4, '')`,
            [tenantId, clientId, carrierName, number]
        );
        const label = `${carrierName}${number ? ` account ${number}` : ' account'}`;
        if (dup.rows[0]) {
            return isNew
                ? { status: 'new', message: 'New customer' }
                : { status: 'skipped', message: `Customer and ${label} already here` };
        }
        await createAccount(db, tenantId, {
            client_id: clientId,
            carrier: carrierName,
            account_number: number,
            account_name: text(r.account_name) || null,
            account_pin: text(r.account_pin) || null,
            plan_amount: planAmount ?? 0,
            payment_due_day: day,
        });
        return isNew
            ? { status: 'new', message: `New customer, with ${label}` }
            : { status: 'updated', message: `${addedNow.has(clientId) ? 'Same customer as an earlier row' : 'Customer already here'}; added ${label}` };
    });

    if (unknownCarriers.size) result.unknown_carriers = [...unknownCarriers.values()];
    return result;
};
