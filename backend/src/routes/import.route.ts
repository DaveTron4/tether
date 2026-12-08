import { Router } from 'express';
import importController from '../controllers/import.controller.js';
import { isAdmin } from '../middleware/auth.middleware.js';

// Importing the store's existing products and customers from a spreadsheet (admins)
const router = Router();

router.post('/products', isAdmin as any, importController.products as any);
router.post('/customers', isAdmin as any, importController.customers as any);

export default router;
