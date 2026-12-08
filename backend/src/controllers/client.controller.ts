import { logError } from '../config/errorReporting.js';
import type { Response } from 'express';
import type { AuthRequest } from '../models/authRequest.interface.js';
import { pool } from '../config/database.js';

// Controller functions for managing clients

// Get all clients
const getAllClients = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const result = await pool.query('SELECT * FROM clients WHERE tenant_id = $1 ORDER BY id ASC', [req.user.tenant_id]);
    res.status(200).json(result.rows);
  } catch (err) {
    logError('Error fetching clients:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Get a single client by ID
const getClientById = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const result = await pool.query('SELECT * FROM clients WHERE id = $1 AND tenant_id = $2', [id, req.user.tenant_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    
    res.status(200).json(result.rows[0]);
  } catch (err) {
    logError('Error fetching client:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Reminder consent: true/false when sent, null when left out (unchanged)
const consentValue = (value: unknown): boolean | null | 'invalid' =>
  value === undefined || value === null ? null : typeof value === 'boolean' ? value : 'invalid';

// Create a new client
const createClient = async (req: AuthRequest, res: Response) => {
  try {
    const {full_name, email, phone_number, zip_code, status, notes, last_visit } = req.body;
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const emailOptIn = consentValue(req.body.email_opt_in);
    const smsOptIn = consentValue(req.body.sms_opt_in);
    if (emailOptIn === 'invalid' || smsOptIn === 'invalid') {
      return res.status(400).json({ error: 'email_opt_in and sms_opt_in must be true or false' });
    }
    const result = await pool.query(
      `INSERT INTO clients (tenant_id, full_name, email, phone_number, zip_code, status, notes, last_visit,
                            email_opt_in, email_opt_in_at, sms_opt_in, sms_opt_in_at, consent_source)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, CASE WHEN $9 THEN NOW() END, $10, CASE WHEN $10 THEN NOW() END,
               CASE WHEN $9 OR $10 THEN 'store' END)
       RETURNING *`,
      [req.user.tenant_id, full_name, email, phone_number, zip_code, status, notes || '', last_visit, !!emailOptIn, !!smsOptIn]
    );
    
    res.status(201).json(result.rows[0]);
  } catch (err) {
    logError('Error creating client:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Update an existing client
const updateClient = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { full_name, phone_number, email, zip_code, status, notes, last_visit } = req.body;
    
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const emailOptIn = consentValue(req.body.email_opt_in);
    const smsOptIn = consentValue(req.body.sms_opt_in);
    if (emailOptIn === 'invalid' || smsOptIn === 'invalid') {
      return res.status(400).json({ error: 'email_opt_in and sms_opt_in must be true or false' });
    }
    // Consent is only changed when sent; the time is recorded when it changes
    const result = await pool.query(
      `UPDATE clients SET full_name = $1, phone_number = $2, email = $3, zip_code = $4, status = $5, notes = $6, last_visit = $7,
         email_opt_in_at = CASE WHEN $10::boolean IS NOT NULL AND $10 <> email_opt_in THEN NOW() ELSE email_opt_in_at END,
         sms_opt_in_at = CASE WHEN $11::boolean IS NOT NULL AND $11 <> sms_opt_in THEN NOW() ELSE sms_opt_in_at END,
         consent_source = CASE WHEN ($10::boolean IS NOT NULL AND $10 <> email_opt_in) OR ($11::boolean IS NOT NULL AND $11 <> sms_opt_in)
                               THEN 'store' ELSE consent_source END,
         email_opt_in = COALESCE($10, email_opt_in),
         sms_opt_in = COALESCE($11, sms_opt_in)
       WHERE id = $8 AND tenant_id = $9 RETURNING *`,
      [full_name, phone_number, email, zip_code, status || 'Active', notes ?? '', last_visit || new Date().toISOString(), id, req.user.tenant_id,
       emailOptIn, smsOptIn]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    
    res.status(200).json(result.rows[0]);
  } catch (err) {
    logError('Error updating client:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Record whether the customer wants reminders (any staff member, at the counter). Can also add or fix the
// email address at the same time, since a customer asked for email reminders needs one.
// PATCH /api/clients/:id/consent  { email_opt_in?, sms_opt_in?, email? }
const updateConsent = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const emailOptIn = consentValue(req.body?.email_opt_in);
    const smsOptIn = consentValue(req.body?.sms_opt_in);
    if (emailOptIn === 'invalid' || smsOptIn === 'invalid') {
      return res.status(400).json({ error: 'email_opt_in and sms_opt_in must be true or false' });
    }
    const email = req.body?.email;
    if (email !== undefined && email !== null &&
        (typeof email !== 'string' || email.length > 100 || (email.trim() !== '' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())))) {
      return res.status(400).json({ error: 'Enter a valid email address' });
    }
    const result = await pool.query(
      `UPDATE clients SET
         email = CASE WHEN $3::boolean THEN NULLIF($4, '') ELSE email END,
         email_opt_in_at = CASE WHEN $5::boolean IS NOT NULL AND $5 <> email_opt_in THEN NOW() ELSE email_opt_in_at END,
         sms_opt_in_at = CASE WHEN $6::boolean IS NOT NULL AND $6 <> sms_opt_in THEN NOW() ELSE sms_opt_in_at END,
         consent_source = CASE WHEN ($5::boolean IS NOT NULL AND $5 <> email_opt_in) OR ($6::boolean IS NOT NULL AND $6 <> sms_opt_in)
                               THEN 'store' ELSE consent_source END,
         email_opt_in = COALESCE($5, email_opt_in),
         sms_opt_in = COALESCE($6, sms_opt_in)
       WHERE id = $1 AND tenant_id = $2 RETURNING *`,
      [req.params['id'], req.user.tenant_id, email !== undefined, typeof email === 'string' ? email.trim() : null, emailOptIn, smsOptIn]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Client not found' });
    const client = result.rows[0];
    if (client.email_opt_in && !client.email) {
      return res.status(200).json({ ...client, warning: 'Add an email address so reminders can be sent' });
    }
    res.status(200).json(client);
  } catch (err) {
    logError('Error updating consent:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Delete a client
const deleteClient = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const result = await pool.query('DELETE FROM clients WHERE id = $1 AND tenant_id = $2 RETURNING *', [id, req.user.tenant_id]);
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }
    
    res.status(200).json({ message: 'Client deleted successfully' });
  } catch (err) {
    logError('Error deleting client:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

// Get client summary (lifetime value and balance due)
const getClientSummary = async (req: AuthRequest, res: Response) => {
  try {
    if (!req.user) return res.status(401).json({ error: 'Unauthorized' });
    const { id } = req.params;

    const result = await pool.query(
      `
      SELECT 
        c.id,
        COALESCE(clv.lifetime_value, 0)::numeric AS lifetime_value,
        COALESCE(cbd.total_balance_due, 0)::numeric AS balance_due,
        
        -- Use subqueries for counts to avoid duplicate row multiplication
        (SELECT COUNT(*) FROM subscriptions WHERE client_id = c.id AND is_active = TRUE) AS active_subscriptions,
        (SELECT COUNT(*) FROM repair_tickets WHERE client_id = c.id) AS total_repairs
        
      FROM clients c
      LEFT JOIN client_lifetime_value clv ON c.id = clv.client_id AND c.tenant_id = clv.tenant_id
      LEFT JOIN client_balance_due cbd ON c.id = cbd.client_id AND c.tenant_id = cbd.tenant_id
      WHERE c.id = $1 AND c.tenant_id = $2
      `,
      [id, req.user.tenant_id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Client not found' });
    }

    const row = result.rows[0];
    res.status(200).json({
      lifetimeValue: parseFloat(row.lifetime_value),
      balanceDue: parseFloat(row.balance_due),
      activeSubscriptions: parseInt(row.active_subscriptions, 10),
      totalRepairs: parseInt(row.total_repairs, 10),
    });
  } catch (err) {
    logError('Error fetching client summary:', err);
    res.status(500).json({ error: 'Internal Server Error' });
  }
};

export default {
  getAllClients,
  getClientById,
  createClient,
  updateClient,
  deleteClient,
  getClientSummary,
  updateConsent,
};
