// A customer's carrier account (phone line, internet...) that the store pays bills for.

export type BillStatus = 'paid' | 'due_soon' | 'overdue' | 'upcoming' | 'no_due_day' | 'inactive';

export const BILL_STATUS_LABELS: Record<BillStatus, string> = {
  paid: 'Paid',
  due_soon: 'Due soon',
  overdue: 'Overdue',
  upcoming: 'Not due yet',
  no_due_day: 'No due day',
  inactive: 'Inactive',
};

export const BILL_STATUS_STYLES: Record<BillStatus, string> = {
  paid: 'bg-green-100 text-green-800',
  due_soon: 'bg-amber-100 text-amber-800',
  overdue: 'bg-red-100 text-red-800',
  upcoming: 'bg-gray-100 text-gray-700',
  no_due_day: 'bg-gray-100 text-gray-500',
  inactive: 'bg-gray-100 text-gray-500',
};

export const SERVICE_TYPES = ['Phone', 'Internet', 'TV', 'Other'] as const;
export type ServiceType = (typeof SERVICE_TYPES)[number];

export interface Subscription {
  id: number;
  client_id: number;
  carrier_id: number | null;
  carrier: string;
  service_type: ServiceType | string;
  account_number: string | null;
  account_name: string | null;
  has_pin: boolean;
  plan_amount: string;
  payment_due_day: number | null;
  is_active: boolean;
  notes: string | null;
  created_at: string;
  client_name: string | null;
  client_phone: string | null;
  last_payment_at: string | null;
  last_payment_amount: string | null;

  // Worked out by the server in the store's time zone
  status: BillStatus;
  next_due_date: string | null;   // 'YYYY-MM-DD'
  days_until_due: number | null;
  days_overdue: number | null;
}

export interface SubscriptionInput {
  client_id?: number;
  carrier_id?: number;
  service_type?: string;
  account_number?: string | null;
  account_name?: string | null;
  account_pin?: string | null;     // leave out to keep the saved PIN; '' removes it
  plan_amount?: number;
  payment_due_day?: number | null;
  notes?: string | null;
  is_active?: boolean;
}
