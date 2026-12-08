import { logError } from '../config/errorReporting.js';
import type { PoolClient } from 'pg';
import { pool } from '../config/database.js';
import { emailMode, sendEmail } from '../config/email.js';
import { HttpError } from '../utils/httpError.js';
import { billCycle, localDate } from '../utils/billCycle.js';
import { formatMoney, toCents } from '../utils/money.js';
import { optionalId } from '../utils/validate.js';
import {
    DEFAULT_TEMPLATES, PLACEHOLDERS, REMINDER_KINDS, SAMPLE_VALUES, type ReminderKind,
    firstName, friendlyDate, lastFour, render, templateFor, validateTemplates,
} from '../utils/reminderTemplates.js';
import { appUrl, oneClickUnsubscribeUrl, unsubscribeUrl } from '../utils/unsubscribe.js';

// ==========================================
// Customer reminders
// ==========================================
// Three kinds, each switched on or off by the store:
//   bill_due      a saved carrier account is due in the next N days and hasn't been paid
//   bill_overdue  a saved carrier account missed its due date N days ago
//   repair_ready  a repair was marked ready for pickup (in the last 3 days)
// Only customers who agreed to email reminders (clients.email_opt_in) and have an email get them.
//
// The scheduler (reminderScheduler.ts) runs every few minutes; a store's reminders go out only between its
// send hours, in its time zone. Each message is claimed in `notifications` before it is sent, and the unique
// (store, channel, kind, dedupe_key) stops the same reminder going out twice, even with two servers running.
// A failed send is retried on later runs, up to 3 tries.

const MAX_ATTEMPTS = 3;
/** An overdue reminder is only sent within this many days after it becomes due, so old debts aren't emailed. */
const OVERDUE_WINDOW_DAYS = 7;
const REPAIR_READY_WINDOW = '3 days';

type Store = {
    tenantId: string;
    name: string;
    phone: string | null;
    address: string | null;
    replyTo: string | null;
    timezone: string;
    enabled: boolean;
    billDue: boolean;
    billDueDays: number;
    billOverdue: boolean;
    billOverdueDays: number;
    repairReady: boolean;
    sendFrom: number;
    sendUntil: number;
    templates: unknown;
    modules: Record<string, boolean>;
    hasAccess: boolean;
};

export type Candidate = {
    kind: ReminderKind;
    client_id: number;
    client_name: string;
    email: string | null;
    /** Why it won't be sent, if it won't */
    blocked: null | 'no_email' | 'not_opted_in';
    subscription_id: number | null;
    repair_ticket_id: number | null;
    dedupe_key: string;
    about: string;
    values: Record<string, string>;
};

const loadStore = async (db: PoolClient, tenantId: string): Promise<Store> => {
    const res = await db.query(
        `SELECT t.store_name, t.contact_phone, t.contact_email, t.address_line1, t.address_city, t.address_state,
                t.address_zip, t.billing_exempt, t.subscription_status,
                s.timezone, s.enabled_modules, s.reminders_enabled, s.reminder_bill_due, s.reminder_bill_due_days,
                s.reminder_bill_overdue, s.reminder_bill_overdue_days, s.reminder_repair_ready,
                s.reminder_send_from, s.reminder_send_until, s.reminder_reply_to, s.reminder_templates
         FROM tenants t JOIN store_settings s ON s.tenant_id = t.id
         WHERE t.id = $1`,
        [tenantId]
    );
    const r = res.rows[0];
    if (!r) throw new HttpError(404, 'Store not found');
    const cityLine = [r.address_city, [r.address_state, r.address_zip].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    return {
        tenantId,
        name: r.store_name,
        phone: r.contact_phone,
        address: [r.address_line1, cityLine].filter(Boolean).join(', ') || null,
        replyTo: r.reminder_reply_to || r.contact_email || null,
        timezone: r.timezone,
        enabled: r.reminders_enabled,
        billDue: r.reminder_bill_due,
        billDueDays: r.reminder_bill_due_days,
        billOverdue: r.reminder_bill_overdue,
        billOverdueDays: r.reminder_bill_overdue_days,
        repairReady: r.reminder_repair_ready,
        sendFrom: r.reminder_send_from,
        sendUntil: r.reminder_send_until,
        templates: r.reminder_templates,
        modules: r.enabled_modules ?? {},
        hasAccess: r.billing_exempt || ['active', 'trialing'].includes(r.subscription_status),
    };
};

/** The hour (0-23) in a time zone. */
export const localHour = (timeZone: string, at: Date = new Date()) =>
    Number(new Intl.DateTimeFormat('en-US', { timeZone, hour: 'numeric', hourCycle: 'h23' }).format(at)) % 24;

/** Whether `hour` is inside the send window. A window like 20 → 8 wraps past midnight. */
export const inSendWindow = (hour: number, from: number, until: number) =>
    from < until ? hour >= from && hour < until : hour >= from || hour < until;

const addDays = (day: string, days: number) => {
    const d = new Date(`${day}T12:00:00Z`);
    d.setUTCDate(d.getUTCDate() + days);
    return d.toISOString().slice(0, 10);
};

const blockedReason = (row: { email: string | null; email_opt_in: boolean }): Candidate['blocked'] =>
    !row.email?.trim() ? 'no_email' : !row.email_opt_in ? 'not_opted_in' : null;

const storeValues = (store: Store) => ({ store_name: store.name, store_phone: store.phone ?? '' });

/** Every reminder that is due for this store today, including customers who can't get it (and why). */
export const findDue = async (db: PoolClient, store: Store, now: Date = new Date()): Promise<Candidate[]> => {
    const today = localDate(store.timezone, now);
    const found: Candidate[] = [];

    if ((store.billDue || store.billOverdue) && store.modules.bill_payments !== false) {
        const accounts = await db.query(
            `SELECT s.id, s.carrier, s.account_number, s.plan_amount, s.payment_due_day,
                    to_char(s.created_at::timestamptz AT TIME ZONE $2, 'YYYY-MM-DD') AS created_date,
                    c.id AS client_id, c.full_name, c.email, c.email_opt_in,
                    (SELECT to_char(MAX(ph.paid_at) AT TIME ZONE $2, 'YYYY-MM-DD') FROM payment_history ph
                     WHERE ph.subscription_id = s.id AND ph.tenant_id = s.tenant_id AND ph.status = 'Paid') AS last_payment_date
             FROM subscriptions s
             JOIN clients c ON c.id = s.client_id AND c.tenant_id = s.tenant_id
             WHERE s.tenant_id = $1 AND s.is_active AND s.payment_due_day IS NOT NULL
             ORDER BY s.id`,
            [store.tenantId, store.timezone]
        );
        for (const a of accounts.rows) {
            const cycle = billCycle({
                dueDay: a.payment_due_day, lastPaidDate: a.last_payment_date, createdDate: a.created_date,
                today, dueSoonDays: store.billDueDays,
            });
            const amountCents = toCents(a.plan_amount);
            const base = {
                ...storeValues(store),
                customer_name: a.full_name, customer_first_name: firstName(a.full_name),
                carrier: a.carrier, account_last4: lastFour(a.account_number),
                amount: amountCents > 0 ? formatMoney(amountCents) : '',
            };
            const common = {
                client_id: a.client_id, client_name: a.full_name, email: a.email, blocked: blockedReason(a),
                subscription_id: a.id, repair_ticket_id: null,
            };

            if (store.billDue && cycle.status === 'due_soon' && cycle.next_due_date) {
                found.push({
                    ...common, kind: 'bill_due',
                    dedupe_key: `account:${a.id}:${cycle.next_due_date}`,
                    about: `${a.carrier} ••${lastFour(a.account_number)} due ${friendlyDate(cycle.next_due_date)}`,
                    values: {
                        ...base, due_date: friendlyDate(cycle.next_due_date),
                        amount_text: amountCents > 0 ? ` of ${formatMoney(amountCents)}` : '',
                    },
                });
            }
            const daysOverdue = cycle.days_overdue ?? 0;
            if (store.billOverdue && cycle.status === 'overdue' &&
                daysOverdue >= store.billOverdueDays && daysOverdue <= store.billOverdueDays + OVERDUE_WINDOW_DAYS) {
                const missed = addDays(today, -daysOverdue);
                found.push({
                    ...common, kind: 'bill_overdue',
                    dedupe_key: `account:${a.id}:${missed}`,
                    about: `${a.carrier} ••${lastFour(a.account_number)} was due ${friendlyDate(missed)}`,
                    values: { ...base, due_date: friendlyDate(missed), days_overdue: String(daysOverdue) },
                });
            }
        }
    }

    if (store.repairReady && store.modules.repairs !== false) {
        const tickets = await db.query(
            `SELECT rt.id, rt.ticket_number, rt.charge_amount, rt.amount_paid,
                    EXTRACT(EPOCH FROM rt.completed_at)::bigint AS ready_at,
                    d.manufacturer, d.model, c.id AS client_id, c.full_name, c.email, c.email_opt_in
             FROM repair_tickets rt
             JOIN clients c ON c.id = rt.client_id AND c.tenant_id = rt.tenant_id
             LEFT JOIN client_devices d ON d.id = rt.device_id AND d.tenant_id = rt.tenant_id
             WHERE rt.tenant_id = $1 AND rt.status = 'Done' AND rt.completed_at IS NOT NULL
               AND rt.completed_at >= NOW() - INTERVAL '${REPAIR_READY_WINDOW}'
             ORDER BY rt.id`,
            [store.tenantId]
        );
        for (const t of tickets.rows) {
            const balanceCents = Math.max(0, toCents(t.charge_amount) - toCents(t.amount_paid));
            const model = (t.model ?? '').trim();
            const maker = (t.manufacturer ?? '').trim();
            const device = model ? (maker && !model.toLowerCase().startsWith(maker.toLowerCase()) ? `${maker} ${model}` : model) : 'device';
            found.push({
                kind: 'repair_ready', client_id: t.client_id, client_name: t.full_name, email: t.email,
                blocked: blockedReason(t), subscription_id: null, repair_ticket_id: t.id,
                dedupe_key: `repair:${t.id}:${t.ready_at}`,
                about: `Repair #${t.ticket_number} (${device}) ready`,
                values: {
                    ...storeValues(store),
                    customer_name: t.full_name, customer_first_name: firstName(t.full_name),
                    device, ticket_number: String(t.ticket_number),
                    balance: formatMoney(balanceCents),
                    balance_text: balanceCents > 0 ? ` The balance due at pickup is ${formatMoney(balanceCents)}.` : '',
                },
            });
        }
    }
    return found;
};

const buildEmail = (store: Store, kind: ReminderKind, values: Record<string, string>, clientId: number | null) =>
    render(templateFor(kind, store.templates), values, {
        name: store.name, phone: store.phone, address: store.address,
        unsubscribeUrl: clientId ? unsubscribeUrl(store.tenantId, clientId) : null,
    });

/** Claims a reminder for sending. Returns its id, or null if it was already sent (or is being sent). */
const claim = async (c: Candidate, tenantId: string, email: { subject: string; text: string }, sentBy: number | null) => {
    const res = await pool.query(
        `INSERT INTO notifications (tenant_id, client_id, channel, kind, subscription_id, repair_ticket_id, dedupe_key,
                                    recipient, subject, body, status, attempts, sent_by)
         VALUES ($1, $2, 'email', $3, $4, $5, $6, $7, $8, $9, 'sending', 1, $10)
         ON CONFLICT (tenant_id, channel, kind, dedupe_key) DO UPDATE
            SET status = 'sending', attempts = notifications.attempts + 1, error = NULL,
                recipient = EXCLUDED.recipient, subject = EXCLUDED.subject, body = EXCLUDED.body, sent_by = EXCLUDED.sent_by
            WHERE notifications.status = 'failed' AND notifications.attempts < ${MAX_ATTEMPTS}
         RETURNING id`,
        [tenantId, c.client_id, c.kind, c.subscription_id, c.repair_ticket_id, c.dedupe_key, c.email!.trim(),
         email.subject, email.text, sentBy]
    );
    return (res.rows[0]?.id as number | undefined) ?? null;
};

const deliver = async (id: number, send: () => Promise<void>) => {
    try {
        await send();
        await pool.query(`UPDATE notifications SET status = 'sent', sent_at = NOW(), error = NULL WHERE id = $1`, [id]);
        return true;
    } catch (err) {
        const message = (err instanceof Error ? err.message : String(err)).slice(0, 500);
        await pool.query(`UPDATE notifications SET status = 'failed', error = $2 WHERE id = $1`, [id, message]);
        return false;
    }
};

export type RunResult = { sent: number; failed: number; skipped?: string };

/**
 * Sends one store's due reminders.
 * `force` (an admin pressing "Send now") sends even outside the send hours.
 */
export const runForStore = async (
    tenantId: string,
    { now = new Date(), force = false, sentBy = null }: { now?: Date; force?: boolean; sentBy?: number | null } = {}
): Promise<RunResult> => {
    const db = await pool.connect();
    let store: Store;
    let due: Candidate[];
    try {
        store = await loadStore(db, tenantId);
        if (!store.enabled) return { sent: 0, failed: 0, skipped: 'Reminders are turned off for this store' };
        if (!store.hasAccess) return { sent: 0, failed: 0, skipped: 'The store subscription is not active' };
        if (!force && !inSendWindow(localHour(store.timezone, now), store.sendFrom, store.sendUntil)) {
            return { sent: 0, failed: 0, skipped: 'Outside the store\'s send hours' };
        }
        due = (await findDue(db, store, now)).filter((c) => !c.blocked);
    } finally {
        db.release();
    }

    let sent = 0;
    let failed = 0;
    for (const c of due) {
        const email = buildEmail(store, c.kind, c.values, c.client_id);
        const id = await claim(c, tenantId, email, sentBy);
        if (!id) continue;   // already sent
        const ok = await deliver(id, () =>
            sendEmail({
                fromName: store.name, to: c.email!.trim(), replyTo: store.replyTo,
                subject: email.subject, text: email.text, html: email.html,
                headers: {
                    'List-Unsubscribe': `<${oneClickUnsubscribeUrl(tenantId, c.client_id)}>`,
                    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
                },
            })
        );
        if (ok) sent++;
        else failed++;
    }
    return { sent, failed };
};

/** Every store with reminders on. Used by the scheduler and `npm run reminders:run`. */
export const runAll = async (now: Date = new Date()) => {
    const stores = await pool.query('SELECT tenant_id FROM store_settings WHERE reminders_enabled ORDER BY tenant_id');
    const totals = { stores: 0, sent: 0, failed: 0 };
    for (const { tenant_id } of stores.rows) {
        try {
            const r = await runForStore(tenant_id, { now });
            if (!r.skipped) totals.stores++;
            totals.sent += r.sent;
            totals.failed += r.failed;
        } catch (err) {
            logError(`Reminders failed for store ${tenant_id}:`, err, { source: 'scheduler', tenantId: tenant_id });
        }
    }
    return totals;
};

// ==========================================
// For the Reminders page
// ==========================================

/** What's due today: who will get a reminder, who already did, and who can't (no email / didn't agree). */
export const outlook = async (db: PoolClient, tenantId: string) => {
    const store = await loadStore(db, tenantId);
    const due = await findDue(db, store);
    const keys = due.map((c) => `${c.kind}|${c.dedupe_key}`);
    const existing = keys.length
        ? await db.query(
            `SELECT kind || '|' || dedupe_key AS key, status, sent_at, error FROM notifications
             WHERE tenant_id = $1 AND channel = 'email' AND kind || '|' || dedupe_key = ANY($2)`,
            [tenantId, keys]
        )
        : { rows: [] };
    const byKey = new Map(existing.rows.map((r) => [r.key, r]));

    const items = due.map((c) => {
        const log = byKey.get(`${c.kind}|${c.dedupe_key}`);
        const state = log ? (log.status as string) : c.blocked ?? 'waiting';
        return {
            kind: c.kind, client_id: c.client_id, client_name: c.client_name, email: c.email,
            subscription_id: c.subscription_id, repair_ticket_id: c.repair_ticket_id, about: c.about,
            state, sent_at: log?.sent_at ?? null, error: log?.error ?? null,
        };
    });
    const hour = localHour(store.timezone);
    return {
        enabled: store.enabled,
        in_send_window: inSendWindow(hour, store.sendFrom, store.sendUntil),
        email_mode: emailMode(),
        items,
    };
};

export const listNotifications = async (db: PoolClient, tenantId: string, query: Record<string, unknown>) => {
    const params: unknown[] = [tenantId];
    const where = ['n.tenant_id = $1'];
    for (const field of ['client_id', 'subscription_id', 'repair_ticket_id'] as const) {
        const id = optionalId(query[field], field);
        if (id) {
            params.push(id);
            where.push(`n.${field} = $${params.length}`);
        }
    }
    if (typeof query.status === 'string' && ['sending', 'sent', 'failed'].includes(query.status)) {
        params.push(query.status);
        where.push(`n.status = $${params.length}`);
    }
    if (typeof query.kind === 'string' && [...REMINDER_KINDS, 'test'].includes(query.kind)) {
        params.push(query.kind);
        where.push(`n.kind = $${params.length}`);
    }
    const res = await db.query(
        `SELECT n.id, n.kind, n.channel, n.client_id, c.full_name AS client_name, n.subscription_id, n.repair_ticket_id,
                n.recipient, n.subject, n.body, n.status, n.error, n.attempts, n.created_at, n.sent_at,
                COALESCE(u.full_name, u.username) AS sent_by_name
         FROM notifications n
         LEFT JOIN clients c ON c.id = n.client_id AND c.tenant_id = n.tenant_id
         LEFT JOIN users u ON u.id = n.sent_by
         WHERE ${where.join(' AND ')}
         ORDER BY n.created_at DESC, n.id DESC
         LIMIT 200`,
        params
    );
    return res.rows;
};

const kindOrThrow = (kind: unknown): ReminderKind => {
    if (typeof kind !== 'string' || !(REMINDER_KINDS as readonly string[]).includes(kind)) {
        throw new HttpError(400, `kind must be one of: ${REMINDER_KINDS.join(', ')}`);
    }
    return kind as ReminderKind;
};

/** The default wording and placeholders, for the setup screen. */
export const templateInfo = () => ({ kinds: REMINDER_KINDS, defaults: DEFAULT_TEMPLATES, placeholders: PLACEHOLDERS, email_mode: emailMode() });

/** Shows a reminder as a customer would get it, with example details. Unsaved wording can be passed in. */
export const preview = async (db: PoolClient, tenantId: string, body: any) => {
    const kind = kindOrThrow(body?.kind);
    const store = await loadStore(db, tenantId);
    if (body?.subject !== undefined || body?.body !== undefined) {
        const error = validateTemplates({ [kind]: { subject: body.subject ?? null, body: body.body ?? null } });
        if (error) throw new HttpError(400, error);
        store.templates = { [kind]: { subject: body.subject, body: body.body } };
    }
    const email = render(templateFor(kind, store.templates), { ...SAMPLE_VALUES[kind], ...storeValues(store) }, {
        name: store.name, phone: store.phone, address: store.address, unsubscribeUrl: `${appUrl()}/unsubscribe?token=example`,
    });
    return { kind, subject: email.subject, text: email.text, html: email.html, reply_to: store.replyTo };
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Sends an example reminder to an address of the admin's choosing, to see how it looks. */
export const sendTest = async (tenantId: string, userId: number, body: any) => {
    const to = typeof body?.to === 'string' ? body.to.trim() : '';
    if (!EMAIL_PATTERN.test(to) || to.length > 100) throw new HttpError(400, 'Enter the email address to send the test to');
    const kind = body?.kind === undefined ? 'bill_due' : kindOrThrow(body.kind);

    const db = await pool.connect();
    let store: Store;
    try {
        store = await loadStore(db, tenantId);
    } finally {
        db.release();
    }
    const email = render(templateFor(kind, store.templates), { ...SAMPLE_VALUES[kind], ...storeValues(store) }, {
        name: store.name, phone: store.phone, address: store.address,
    });
    const subject = `[Test] ${email.subject}`.slice(0, 255);
    const res = await pool.query(
        `INSERT INTO notifications (tenant_id, channel, kind, dedupe_key, recipient, subject, body, status, attempts, sent_by)
         VALUES ($1, 'email', 'test', $2, $3, $4, $5, 'sending', 1, $6) RETURNING id`,
        [tenantId, `test:${Date.now()}:${Math.random().toString(36).slice(2, 8)}`, to, subject, email.text, userId]
    );
    const id = res.rows[0].id as number;
    const ok = await deliver(id, () =>
        sendEmail({ fromName: store.name, to, replyTo: store.replyTo, subject, text: email.text, html: email.html })
    );
    const row = await pool.query('SELECT id, status, error, recipient, subject FROM notifications WHERE id = $1', [id]);
    if (!ok) throw new HttpError(502, `The test email could not be sent: ${row.rows[0].error}`);
    return { ...row.rows[0], email_mode: emailMode() };
};
