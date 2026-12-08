import { pool } from '../config/database.js';

// ==========================================
// Cross-store reference checks
// ==========================================
// Foreign keys only prove a row exists, not that it belongs to the caller's store.
// Before saving an ID that came from the request (client_id, device_id...), check it here.

const TABLES = {
  clients: 'clients',
  client_devices: 'client_devices',
  subscriptions: 'subscriptions',
  products: 'products',
  repair_tickets: 'repair_tickets',
} as const;

export type TenantTable = keyof typeof TABLES;

export const belongsToTenant = async (table: TenantTable, id: unknown, tenantId: string): Promise<boolean> => {
  const numericId = Number(id);
  if (!Number.isInteger(numericId) || numericId <= 0) return false;
  const result = await pool.query(`SELECT 1 FROM ${TABLES[table]} WHERE id = $1 AND tenant_id = $2`, [numericId, tenantId]);
  return result.rows.length > 0;
};
