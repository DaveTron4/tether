import { Router } from 'express';
import saleController from '../controllers/sale.controller.js';
import { isAdmin } from '../middleware/auth.middleware.js';

const router = Router();

// Sales. All staff check out and look up receipts (to reprint); refunds are admin-only.
router.post('/', saleController.createSale);
router.get('/', saleController.getAllSales);
router.get('/:id', saleController.getSaleById);
router.post('/:id/refund', isAdmin as any, saleController.refund);

export default router;
