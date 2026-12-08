import jwt from 'jsonwebtoken';

// The login token the app sends with every request. It ends after JWT_EXPIRES_IN (12h by default),
// or earlier when the password changes or the login is turned off (middleware/auth.middleware.ts).
export type LoginUser = { id: number; tenant_id: string; username: string; role: string };

export const signLoginToken = (user: LoginUser): string => {
    const secret = process.env.JWT_SECRET;
    if (!secret) throw new Error('JWT_SECRET is not set');
    return jwt.sign(
        // at: when it was issued, to the millisecond (iat is whole seconds), compared with password_changed_at
        { id: user.id, tenant_id: user.tenant_id, username: user.username, role: user.role, at: Date.now() },
        secret,
        { expiresIn: process.env.JWT_EXPIRES_IN || '12h' } as jwt.SignOptions
    );
};
