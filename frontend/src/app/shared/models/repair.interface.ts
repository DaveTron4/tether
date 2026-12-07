// Repair tickets, as returned by /api/repairs.
// Money values arrive from the API as strings ("129.00"); use Number() before doing maths.

export type RepairStatus = 'Intake' | 'In Progress' | 'Waiting for Parts' | 'Done' | 'Picked Up' | 'Cancelled';

/** Statuses still in the shop, in workflow order (the board's columns) */
export const ACTIVE_REPAIR_STATUSES: RepairStatus[] = ['Intake', 'In Progress', 'Waiting for Parts', 'Done'];
export const ALL_REPAIR_STATUSES: RepairStatus[] = [...ACTIVE_REPAIR_STATUSES, 'Picked Up', 'Cancelled'];

/** What staff see. 'Done' means the repair is finished and waiting for the customer. */
export const REPAIR_STATUS_LABELS: Record<RepairStatus, string> = {
  'Intake': 'Checked in',
  'In Progress': 'In progress',
  'Waiting for Parts': 'Waiting for parts',
  'Done': 'Ready for pickup',
  'Picked Up': 'Picked up',
  'Cancelled': 'Cancelled',
};

/** Tailwind classes for each status badge */
export const REPAIR_STATUS_STYLES: Record<RepairStatus, string> = {
  'Intake': 'bg-gray-100 text-gray-800 border-gray-300',
  'In Progress': 'bg-blue-50 text-blue-800 border-blue-200',
  'Waiting for Parts': 'bg-amber-50 text-amber-800 border-amber-200',
  'Done': 'bg-green-50 text-green-800 border-green-200',
  'Picked Up': 'bg-slate-100 text-slate-600 border-slate-200',
  'Cancelled': 'bg-red-50 text-red-700 border-red-200',
};

/** One row in the repairs list or board */
export interface RepairTicket {
  id: number;
  ticket_number: number;
  status: RepairStatus;
  issue_description: string | null;
  client_id: number;
  device_id: number | null;
  estimated_cost: string | null;
  charge_amount: string;
  amount_paid: string;
  balance: string;
  parts_cost: string;
  promised_at: string | null;
  created_at: string;
  completed_at: string | null;
  picked_up_at: string | null;
  technician_id: number | null;
  client_name: string;
  client_phone: string | null;
  device_label: string | null;
  device_imei: string | null;
  technician_name: string | null;
}

export interface RepairPart {
  id: number;
  product_id: number;
  product_name: string;
  barcode: string;
  quantity: number;
  unit_cost: string;
  created_at: string;
}

export interface RepairPayment {
  sale_id: number;
  created_at: string;
  payment_method: string;
  /** Negative for refunds */
  amount: string;
  employee: string | null;
}

export interface RepairEvent {
  id: number;
  event_type: 'created' | 'status' | 'payment' | 'refund' | 'part_added' | 'part_removed' | 'updated';
  from_status: RepairStatus | null;
  to_status: RepairStatus | null;
  note: string | null;
  created_at: string;
  user_name: string | null;
}

/** Everything about one ticket */
export interface RepairTicketDetail extends RepairTicket {
  condition_notes: string | null;
  internal_notes: string | null;
  updated_at: string;
  client_email: string | null;
  client_email_opt_in: boolean;
  device_type: string | null;
  manufacturer: string | null;
  model: string | null;
  device_color: string | null;
  device_passcode: string | null;
  created_by_name: string | null;
  parts: RepairPart[];
  payments: RepairPayment[];
  events: RepairEvent[];
}

export interface PaymentInput {
  amount: number;
  payment_method: string;
}

/** Intake: pick an existing customer/device, or enter new ones */
export interface RepairIntakeInput {
  client_id?: number;
  client?: { full_name: string; phone_number?: string; email?: string; email_opt_in?: boolean };
  device_id?: number;
  device?: {
    device_type?: string;
    manufacturer?: string;
    model: string;
    imei_serial?: string;
    color?: string;
    device_passcode?: string;
  };
  issue_description: string;
  condition_notes?: string;
  internal_notes?: string;
  quoted_price?: number;
  promised_at?: string | null;
  technician_id?: number | null;
  deposit?: PaymentInput;
}

export interface RepairUpdateInput {
  issue_description?: string;
  condition_notes?: string | null;
  internal_notes?: string | null;
  quoted_price?: number;
  promised_at?: string | null;
  technician_id?: number | null;
}

export interface Technician {
  id: number;
  name: string;
  role: string;
}
