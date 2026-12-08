import { Router } from 'express';
import { verifyToken } from '../middleware/auth.middleware.js';
import { requireStripe } from '../config/stripe.js';
import { createCheckoutSession, createBillingPortalSession, getSubscriptionStatus, confirmCheckoutProvisioning } from '../controllers/stripe.controller.js';

const router = Router();

// Public: New tenant signup → Stripe Checkout
router.post('/checkout', requireStripe, createCheckoutSession as any);
// Public: Confirm provisioning (frontend polls success page)
router.get('/checkout/confirm', requireStripe, confirmCheckoutProvisioning as any);

// Webhook is handled at the app level in index.ts (needs raw body before express.json())

// Authenticated: Admin manages billing via Stripe Portal
router.post('/billing-portal', requireStripe, verifyToken as any, createBillingPortalSession as any);

// Authenticated: Check current subscription status
router.get('/subscription-status', verifyToken as any, getSubscriptionStatus as any);

export default router;
