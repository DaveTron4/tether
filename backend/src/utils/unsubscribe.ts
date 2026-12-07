import crypto from 'node:crypto';

// Unsubscribe links: a signed token naming the store and the customer, so the link works without logging in
// and can't be changed to unsubscribe someone else. Signed with UNSUBSCRIBE_SECRET, or JWT_SECRET if unset.

const secret = () => process.env.UNSUBSCRIBE_SECRET || process.env.JWT_SECRET || '';

const sign = (payload: string) => crypto.createHmac('sha256', secret()).update(`unsubscribe:${payload}`).digest('base64url');

export const unsubscribeToken = (tenantId: string, clientId: number): string => {
    const payload = Buffer.from(`${tenantId}:${clientId}`).toString('base64url');
    return `${payload}.${sign(payload)}`;
};

/** The store and customer a token is for, or null if it isn't a valid token. */
export const readUnsubscribeToken = (token: unknown): { tenantId: string; clientId: number } | null => {
    if (typeof token !== 'string' || token.length > 300) return null;
    const [payload, signature] = token.split('.');
    if (!payload || !signature) return null;
    const expected = Buffer.from(sign(payload));
    const given = Buffer.from(signature);
    if (expected.length !== given.length || !crypto.timingSafeEqual(expected, given)) return null;

    const [tenantId, clientId] = Buffer.from(payload, 'base64url').toString().split(':');
    const id = Number(clientId);
    if (!tenantId || !Number.isInteger(id) || id <= 0) return null;
    return { tenantId, clientId: id };
};

/** Public address of the app, for links in emails (APP_URL, else FRONTEND_URL). */
export const appUrl = () => (process.env.APP_URL || process.env.FRONTEND_URL || 'http://localhost:4200').replace(/\/+$/, '');

export const unsubscribeUrl = (tenantId: string, clientId: number) =>
    `${appUrl()}/unsubscribe?token=${encodeURIComponent(unsubscribeToken(tenantId, clientId))}`;

export const oneClickUnsubscribeUrl = (tenantId: string, clientId: number) =>
    `${appUrl()}/api/public/unsubscribe?token=${encodeURIComponent(unsubscribeToken(tenantId, clientId))}`;
