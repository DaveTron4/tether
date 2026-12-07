import { inTransaction } from '../utils/transaction.js';
import { getDashboard } from '../services/dashboard.service.js';

// GET /api/dashboard  The home screen's numbers (see services/dashboard.service.ts)
const get = inTransaction((db, actor) => getDashboard(db, actor));

export default { get };
