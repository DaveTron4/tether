export type CommissionType = 'percent' | 'flat' | 'none';

export interface Carrier {
  id: number;
  name: string;
  service_type: string;
  commission_type: CommissionType;
  commission_value: string;
  customer_fee: string;
  is_active: boolean;
}

export interface CarrierInput {
  name?: string;
  service_type?: string;
  commission_type?: CommissionType;
  commission_value?: number;
  customer_fee?: number;
  is_active?: boolean;
}

/** Where the store sends the money: the carrier's dealer site, or a service covering several carriers */
export interface PaymentService {
  id: number;
  name: string;
  is_active: boolean;
}

export interface BillPayment {
  id: number;
  receipt_number: number;
  status: 'Paid' | 'Voided';
  paid_at: string;
  subscription_id: number | null;
  client_id: number | null;
  carrier_id: number | null;
  carrier_name: string;
  account_number: string | null;
  payment_service_id: number | null;
  payment_service_name: string | null;
  amount_paid: string;        // sent to the carrier
  customer_fee: string;       // the store's fee
  total_collected: string;    // amount + fee
  payment_method: string;
  confirmation_number: string | null;
  commission_amount: string;  // expected from the carrier
  notes: string | null;
  voided_at: string | null;
  void_reason: string | null;
  client_name: string | null;
  client_phone: string | null;
  employee_name: string | null;
  voided_by_name: string | null;
}

export interface BillPaymentInput {
  // A saved account...
  subscription_id?: number;
  // ...or a number typed in at the counter
  carrier_id?: number;
  account_number?: string;
  client_id?: number;
  save_account?: boolean;
  payment_due_day?: number | null;
  account_pin?: string | null;

  amount: number;
  customer_fee?: number;
  payment_method: string;
  payment_service_id?: number | null;
  confirmation_number?: string | null;
  notes?: string | null;
}

export interface ReportTotals {
  payments: number;
  bill_total: string;
  fees: string;
  commission: string;
}

export interface CommissionReport {
  from: string;
  to: string;
  timezone: string;
  totals: ReportTotals;
  voided_count: number;
  by_carrier: (ReportTotals & { carrier: string })[];
  by_service: (ReportTotals & { service: string })[];
}

/** Common carriers, offered as one-click suggestions when a store sets up its list. */
export const SUGGESTED_CARRIERS: { name: string; service_type: string }[] = [
  { name: 'Metro by T-Mobile', service_type: 'Phone' },
  { name: 'Cricket Wireless', service_type: 'Phone' },
  { name: 'Boost Mobile', service_type: 'Phone' },
  { name: 'T-Mobile', service_type: 'Phone' },
  { name: 'AT&T', service_type: 'Phone' },
  { name: 'Verizon', service_type: 'Phone' },
  { name: 'Total Wireless', service_type: 'Phone' },
  { name: 'Simple Mobile', service_type: 'Phone' },
  { name: 'Straight Talk', service_type: 'Phone' },
  { name: 'Tracfone', service_type: 'Phone' },
  { name: 'Ultra Mobile', service_type: 'Phone' },
  { name: 'H2O Wireless', service_type: 'Phone' },
  { name: 'Lyca Mobile', service_type: 'Phone' },
  { name: 'Visible', service_type: 'Phone' },
];
