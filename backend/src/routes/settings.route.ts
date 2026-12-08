import { Router } from 'express';
import settingsController from '../controllers/settings.controller.js';
import { isAdmin } from '../middleware/auth.middleware.js';

const router = Router();

// Get this store's settings
router.get('/', settingsController.getSettings);

// Update this store's settings (admins only)
router.put('/', isAdmin as any, settingsController.updateSettings);

export default router;
