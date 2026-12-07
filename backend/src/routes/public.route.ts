import express, { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import reminderController from '../controllers/reminder.controller.js';

// Pages customers reach from an email, without logging in
const router = Router();
router.use(rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: 'draft-8', legacyHeaders: false }));

router.get('/unsubscribe', reminderController.unsubscribeStatus);
// Email apps' one-click unsubscribe posts a form body
router.post('/unsubscribe', express.urlencoded({ extended: false, limit: '2kb' }), reminderController.unsubscribe);

export default router;
