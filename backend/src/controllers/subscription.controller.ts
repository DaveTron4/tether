import { inTransaction, idParam } from '../utils/transaction.js';
import * as bills from '../services/billPayment.service.js';

// A customer's carrier accounts ("subscriptions": phone line, internet...).
// The rules live in services/billPayment.service.ts.

// GET /api/subscriptions?client_id=&q=&status=overdue,due_soon&include_inactive=true
// Each account comes with its bill status (paid / due_soon / overdue / upcoming) and next due date.
const getClientSubscriptions = inTransaction((db, actor, req) => bills.listAccounts(db, actor.tenantId, req.query));

// GET /api/subscriptions/:id
const getSubscription = inTransaction((db, actor, req) => bills.getAccount(db, actor.tenantId, idParam(req)));

// GET /api/subscriptions/:id/pin — shown only when staff ask for it
const getSubscriptionPin = inTransaction((db, actor, req) => bills.getAccountPin(db, actor.tenantId, idParam(req)));

// POST /api/subscriptions  { client_id, carrier_id | carrier, account_number?, account_pin?, plan_amount, payment_due_day?, ... }
const createSubscription = inTransaction((db, actor, req) => bills.createAccount(db, actor.tenantId, req.body), 201);

// PUT /api/subscriptions/:id
const updateSubscription = inTransaction((db, actor, req) => bills.updateAccount(db, actor.tenantId, idParam(req), req.body));

export default {
    getClientSubscriptions,
    getSubscription,
    getSubscriptionPin,
    createSubscription,
    updateSubscription,
};
