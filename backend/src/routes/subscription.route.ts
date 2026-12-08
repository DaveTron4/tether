import { Router } from 'express';
import subscriptionController from '../controllers/subscription.controller.js';

const router = Router();

// Customer carrier accounts. All staff can add and edit them: it happens at the counter.
router.get('/', subscriptionController.getClientSubscriptions);
router.get('/:id', subscriptionController.getSubscription);
router.get('/:id/pin', subscriptionController.getSubscriptionPin);
router.post('/', subscriptionController.createSubscription);
router.put('/:id', subscriptionController.updateSubscription);

export default router;
