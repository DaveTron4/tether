import type { Response } from 'express';
import type { PoolClient } from 'pg';
import type { AuthRequest } from '../models/authRequest.interface.js';
import { pool } from '../config/database.js';
import { HttpError } from '../utils/httpError.js';
import * as repairs from '../services/repair.service.js';

// Controller functions for repair tickets. The rules live in services/repair.service.ts.

type Handler = (db: PoolClient, actor: repairs.Actor, req: AuthRequest) => Promise<unknown>;

// Runs a handler in a transaction and turns its result or error into a response.
// Writes return the updated ticket so the screen can refresh from one response.
const inTransaction = (handler: Handler, successStatus = 200) => async (req: AuthRequest, res: Response) => {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const actor = { tenantId: req.user.tenant_id, userId: req.user.id };

    const db = await pool.connect();
    try {
        await db.query('BEGIN');
        const result = await handler(db, actor, req);
        await db.query('COMMIT');
        return res.status(successStatus).json(result);
    } catch (err) {
        await db.query('ROLLBACK');
        if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
        console.error(`Repair request failed (${req.method} ${req.originalUrl}):`, err);
        return res.status(500).json({ error: 'Internal Server Error' });
    } finally {
        db.release();
    }
};

const ticketId = (req: AuthRequest) => req.params['id'];

// GET /api/repairs?status=&active=true&client_id=&q=
const getAllRepairs = inTransaction((db, actor, req) => repairs.listTickets(db, actor.tenantId, req.query));

// GET /api/repairs/by-client?client_id=  (kept for the customer page)
const getRepairsByClientId = inTransaction(async (db, actor, req) => {
    if (!req.query['client_id']) throw new HttpError(400, 'Client ID is required');
    return repairs.listTickets(db, actor.tenantId, { client_id: req.query['client_id'] });
});

// GET /api/repairs/technicians — staff who can be assigned to a repair
const getTechnicians = inTransaction(async (db, actor) => {
    const result = await db.query(
        `SELECT id, COALESCE(full_name, username) AS name, role FROM users
         WHERE tenant_id = $1 ORDER BY COALESCE(full_name, username)`,
        [actor.tenantId]
    );
    return result.rows;
});

// GET /api/repairs/:id — everything about one ticket (parts, payments, history)
const getRepairById = inTransaction((db, actor, req) => repairs.getTicket(db, actor.tenantId, ticketId(req)));

// POST /api/repairs — intake
const createRepair = inTransaction(async (db, actor, req) => {
    const { ticketId: id, sale } = await repairs.createTicket(db, actor, req.body || {});
    return { ticket: await repairs.getTicket(db, actor.tenantId, id), sale };
}, 201);

// PUT /api/repairs/:id — edit details
const updateRepair = inTransaction(async (db, actor, req) => {
    await repairs.updateTicket(db, actor, ticketId(req), req.body || {});
    return repairs.getTicket(db, actor.tenantId, ticketId(req));
});

// POST /api/repairs/:id/status  { status, note? }
const changeStatus = inTransaction(async (db, actor, req) => {
    await repairs.changeStatus(db, actor, ticketId(req), req.body?.status, req.body?.note);
    return repairs.getTicket(db, actor.tenantId, ticketId(req));
});

// POST /api/repairs/:id/parts  { product_id, quantity? }
const addPart = inTransaction(async (db, actor, req) => {
    await repairs.addPart(db, actor, ticketId(req), req.body || {});
    return repairs.getTicket(db, actor.tenantId, ticketId(req));
});

// DELETE /api/repairs/:id/parts/:partId
const removePart = inTransaction(async (db, actor, req) => {
    await repairs.removePart(db, actor, ticketId(req), req.params['partId']);
    return repairs.getTicket(db, actor.tenantId, ticketId(req));
});

// POST /api/repairs/:id/payments  { amount, payment_method }
const takePayment = inTransaction(async (db, actor, req) => {
    const sale = await repairs.takePayment(db, actor, ticketId(req), req.body || {});
    return { ticket: await repairs.getTicket(db, actor.tenantId, ticketId(req)), sale };
}, 201);

// POST /api/repairs/:id/refunds  { amount, payment_method, reason? }  (admins)
const refundPayment = inTransaction(async (db, actor, req) => {
    await repairs.refundPayment(db, actor, ticketId(req), req.body || {});
    return repairs.getTicket(db, actor.tenantId, ticketId(req));
}, 201);

// POST /api/repairs/:id/pickup  { payment?: { amount, payment_method }, allow_balance? }
const pickUp = inTransaction(async (db, actor, req) => {
    const { sale } = await repairs.pickUp(db, actor, ticketId(req), req.body || {});
    return { ticket: await repairs.getTicket(db, actor.tenantId, ticketId(req)), sale };
});

export default {
    getAllRepairs,
    getRepairsByClientId,
    getTechnicians,
    getRepairById,
    createRepair,
    updateRepair,
    changeStatus,
    addPart,
    removePart,
    takePayment,
    refundPayment,
    pickUp,
};
