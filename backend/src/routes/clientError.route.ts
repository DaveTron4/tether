import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { reportError } from '../config/errorReporting.js';

// POST /api/client-errors  An error in someone's browser (sent by the app's ErrorHandler), passed on to
// Sentry. Public, because errors can happen before logging in; at most 30 per IP per 15 minutes.
// If a login token comes with it, the store and login ids are attached (nothing else about the person).
const router = Router();

router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }));

const clip = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : undefined);

router.post('/', (req, res) => {
  const body = req.body ?? {};
  const message = clip(body.message, 500);
  if (!message) return res.status(400).json({ error: 'message is required' });

  let tenantId: string | undefined;
  let userId: number | undefined;
  const token = req.get('authorization')?.split(' ')[1];
  if (token && process.env.JWT_SECRET) {
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET) as { tenant_id?: string; id?: number };
      tenantId = decoded.tenant_id;
      userId = decoded.id;
    } catch {
      // Expired or invalid: report without them
    }
  }

  const err = new Error(message);
  err.name = 'BrowserError';
  const stack = clip(body.stack, 4000);
  if (stack) err.stack = stack;
  reportError(err, {
    source: 'browser',
    tenantId,
    userId,
    // The page's path only: no query string (it can hold tokens)
    route: clip(body.page, 200)?.split('?')[0],
    extra: { userAgent: clip(req.get('user-agent'), 300), appVersion: clip(body.app_version, 40) },
  });
  res.status(204).end();
});

export default router;
