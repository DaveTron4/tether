// ==========================================
// Reminder wording
// ==========================================
// Each kind of reminder has default wording. A store can replace the subject and/or body with its own;
// {placeholders} are filled in when it is sent. Unknown placeholders are left as typed.
// Every email ends with the store's details and an unsubscribe link, which a store can't remove.

export const REMINDER_KINDS = ['bill_due', 'bill_overdue', 'repair_ready'] as const;
export type ReminderKind = (typeof REMINDER_KINDS)[number];

export type Template = { subject: string; body: string };

export const DEFAULT_TEMPLATES: Record<ReminderKind, Template> = {
    bill_due: {
        subject: 'Your {carrier} bill is due {due_date}',
        body:
            'Hi {customer_first_name},\n\n' +
            'This is a reminder from {store_name}: your {carrier} bill for the account ending in {account_last4}' +
            '{amount_text} is due on {due_date}.\n\n' +
            "Stop by and we'll pay it for you.",
    },
    bill_overdue: {
        subject: 'Your {carrier} bill is past due',
        body:
            'Hi {customer_first_name},\n\n' +
            'Your {carrier} bill for the account ending in {account_last4} was due on {due_date} and we have ' +
            "no payment for it at {store_name}. If you haven't paid it yet, come by and we'll take care of it " +
            'today so your service stays on.\n\n' +
            'Already paid it somewhere else? Then you can ignore this message.',
    },
    repair_ready: {
        subject: 'Your {device} is ready for pickup',
        body:
            'Hi {customer_first_name},\n\n' +
            'Good news: your {device} (repair #{ticket_number}) is ready for pickup at {store_name}.{balance_text}\n\n' +
            'Bring your claim slip or ID when you come in.',
    },
};

/** What each placeholder means, shown to the store when it edits the wording. */
export const PLACEHOLDERS: Record<ReminderKind, Record<string, string>> = {
    bill_due: {
        customer_name: 'Customer name',
        customer_first_name: 'First name',
        store_name: 'Your store name',
        store_phone: 'Your phone',
        carrier: 'Carrier',
        account_last4: 'Last 4 of the account number',
        amount: 'Plan amount, e.g. $45.00',
        amount_text: '" of $45.00", or nothing if no amount is saved',
        due_date: 'Due date, e.g. Mon, Dec 15',
    },
    bill_overdue: {
        customer_name: 'Customer name',
        customer_first_name: 'First name',
        store_name: 'Your store name',
        store_phone: 'Your phone',
        carrier: 'Carrier',
        account_last4: 'Last 4 of the account number',
        amount: 'Plan amount',
        due_date: 'The missed due date',
        days_overdue: 'Days since it was due',
    },
    repair_ready: {
        customer_name: 'Customer name',
        customer_first_name: 'First name',
        store_name: 'Your store name',
        store_phone: 'Your phone',
        device: 'Device, e.g. iPhone 13',
        ticket_number: 'Repair number',
        balance: 'Balance due at pickup',
        balance_text: '" The balance due at pickup is $80.00.", or nothing if paid',
    },
};

export const SUBJECT_MAX = 200;
export const BODY_MAX = 2000;

/** The store's wording for a kind, falling back to the default for an empty subject or body. */
export const templateFor = (kind: ReminderKind, custom: unknown): Template => {
    const own = (custom && typeof custom === 'object' ? (custom as Record<string, Partial<Template>>)[kind] : null) ?? {};
    return {
        subject: own.subject?.trim() || DEFAULT_TEMPLATES[kind].subject,
        body: own.body?.trim() || DEFAULT_TEMPLATES[kind].body,
    };
};

/** Replaces {name} with values[name]. Unknown names stay as they are. */
export const fill = (text: string, values: Record<string, string>): string =>
    text.replace(/\{([a-z0-9_]+)\}/g, (match, name: string) => (Object.hasOwn(values, name) ? values[name]! : match));

/** Validates a store's custom wording ({ kind: { subject, body } }). Returns an error or null. */
export const validateTemplates = (value: unknown): string | null => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return 'reminder_templates must be an object';
    for (const [kind, template] of Object.entries(value)) {
        if (!(REMINDER_KINDS as readonly string[]).includes(kind)) return `Unknown reminder "${kind}"`;
        if (typeof template !== 'object' || template === null || Array.isArray(template)) return `${kind} must be an object`;
        for (const [key, text] of Object.entries(template)) {
            if (key !== 'subject' && key !== 'body') return `Unknown field "${key}" in ${kind}`;
            if (text !== null && typeof text !== 'string') return `${kind}.${key} must be text`;
            const max = key === 'subject' ? SUBJECT_MAX : BODY_MAX;
            if (typeof text === 'string' && text.length > max) return `${kind}.${key} must be at most ${max} characters`;
            if (key === 'subject' && typeof text === 'string' && /[\r\n]/.test(text)) return 'A subject must be one line';
        }
    }
    return null;
};

export type StoreFooter = { name: string; phone?: string | null; address?: string | null; unsubscribeUrl?: string | null };

const escapeHtml = (text: string) =>
    text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** The finished email: the store's wording filled in, plus the footer, as plain text and simple HTML. */
export const render = (template: Template, values: Record<string, string>, store: StoreFooter) => {
    const subject = fill(template.subject, values).replace(/[\r\n]+/g, ' ').trim().slice(0, 255);
    const body = fill(template.body, values).trim();
    const contact = [store.name, store.phone, store.address].filter(Boolean).join(' · ');
    const why = `You're getting this because you asked ${store.name} to send you reminders.`;

    const text = [body, '', '--', contact, why, store.unsubscribeUrl ? `Stop these emails: ${store.unsubscribeUrl}` : '']
        .filter((line, i, all) => !(line === '' && i === all.length - 1))
        .join('\n');

    const paragraphs = body
        .split(/\n{2,}/)
        .map((p) => `<p style="margin:0 0 14px">${escapeHtml(p).replace(/\n/g, '<br>')}</p>`)
        .join('');
    const unsubscribe = store.unsubscribeUrl
        ? ` <a href="${escapeHtml(store.unsubscribeUrl)}" style="color:#6b7280">Stop these emails</a>`
        : '';
    const html =
        `<div style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#111827;max-width:560px">` +
        paragraphs +
        `<hr style="border:none;border-top:1px solid #e5e7eb;margin:20px 0">` +
        `<p style="margin:0;font-size:13px;color:#374151">${escapeHtml(contact)}</p>` +
        `<p style="margin:6px 0 0;font-size:12px;color:#6b7280">${escapeHtml(why)}${unsubscribe}</p></div>`;

    return { subject, text, html, body };
};

/** "Mon, Dec 15" for a 'YYYY-MM-DD' date. */
export const friendlyDate = (day: string) =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

export const firstName = (fullName: string | null | undefined) => (fullName ?? '').trim().split(/\s+/)[0] || 'there';

export const lastFour = (account: string | null | undefined) => {
    const clean = (account ?? '').replace(/\s/g, '');
    return clean.length > 4 ? clean.slice(-4) : clean || '----';
};

/** Example values for previewing the wording in settings. */
export const SAMPLE_VALUES: Record<ReminderKind, Record<string, string>> = {
    bill_due: {
        customer_name: 'Maria Lopez', customer_first_name: 'Maria', carrier: 'Metro', account_last4: '0123',
        amount: '$45.00', amount_text: ' of $45.00', due_date: 'Mon, Dec 15',
    },
    bill_overdue: {
        customer_name: 'Maria Lopez', customer_first_name: 'Maria', carrier: 'Metro', account_last4: '0123',
        amount: '$45.00', due_date: 'Mon, Dec 15', days_overdue: '2',
    },
    repair_ready: {
        customer_name: 'Maria Lopez', customer_first_name: 'Maria', device: 'iPhone 13', ticket_number: '42',
        balance: '$80.00', balance_text: ' The balance due at pickup is $80.00.',
    },
};
