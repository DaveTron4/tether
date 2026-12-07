import { Router } from 'express';
import reminderController from '../controllers/reminder.controller.js';
import { isAdmin } from '../middleware/auth.middleware.js';

const router = Router();

// Staff can see which reminders went out (e.g. "did they get the repair email?"); setting them up is for admins
router.get('/', reminderController.list);
router.get('/outlook', isAdmin as any, reminderController.getOutlook);
router.get('/templates', isAdmin as any, reminderController.templates);
router.post('/preview', isAdmin as any, reminderController.getPreview);
router.post('/run', isAdmin as any, reminderController.run);
router.post('/test', isAdmin as any, reminderController.test);

export default router;
