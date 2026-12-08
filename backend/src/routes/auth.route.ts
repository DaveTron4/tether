import { Router } from 'express';
import authController from '../controllers/auth.controller.js';
import { verifyToken, isAdmin } from '../middleware/auth.middleware.js';
import { requireLimit } from '../middleware/featureGate.middleware.js';
import { rateLimit } from 'express-rate-limit';

const router = Router();

// Auth routes
// Slows down password guessing: 10 failed attempts per IP per 15 minutes.
// Successful logins don't count, so a busy store with one IP isn't locked out.
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: { error: 'Too many failed login attempts. Please wait 15 minutes and try again.' },
});

// User login
router.post('/login', loginLimiter, authController.login);

// User registration (enforces employee plan limit)
router.post('/register', verifyToken, isAdmin, requireLimit('maxEmployees') as any, authController.register);

export default router;