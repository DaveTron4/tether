import { inTransaction } from '../utils/transaction.js';
import { importCustomers, importProducts } from '../services/import.service.js';

// POST /api/import/products   { rows, update_existing?, make_barcodes?, dry_run? }
// POST /api/import/customers  { rows, dry_run? }
// dry_run (the default) checks every row and reports what would happen, without saving anything.
const products = inTransaction((db, actor, req) => importProducts(db, actor.tenantId, req.body || {}));
const customers = inTransaction((db, actor, req) => importCustomers(db, actor.tenantId, req.body || {}));

export default { products, customers };
