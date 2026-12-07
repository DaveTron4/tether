import { Router } from 'express';
import endOfDayController from '../controllers/endOfDay.controller.js';
import { isAdmin } from '../middleware/auth.middleware.js';

const router = Router();

// Everyone on staff can see the day and close the drawer (commission and per-person totals are only
// returned to admins); changing a closed day and the history are for admins.
router.get('/', endOfDayController.getDay);
router.post('/close', endOfDayController.close);
router.get('/history', isAdmin as any, endOfDayController.history);

export default router;
