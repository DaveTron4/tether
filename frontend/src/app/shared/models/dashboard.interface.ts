// GET /api/dashboard: the home screen's numbers. Money fields are null when the store
// uses blind closing and the person isn't an admin.

export interface DashboardDay {
  day: string; // 'YYYY-MM-DD' in the store's time zone
  store_money: number | null;
  sales: number;
  bill_payments: number;
}

export interface DashboardReadyRepair {
  id: number;
  ticket_number: string;
  client_name: string;
  client_phone: string | null;
  device_label: string | null;
  balance: number;
  days_waiting: number;
}

export interface DashboardBillAccount {
  id: number;
  client_id: number;
  client_name: string;
  client_phone: string | null;
  carrier: string;
  account_number: string | null;
  plan_amount: number;
  status: 'overdue' | 'due_soon';
  next_due_date: string | null;
  days_until_due: number | null;
  days_overdue: number | null;
}

export interface DashboardLowStock {
  id: number;
  name: string;
  barcode: string | null;
  stock_quantity: number;
  min_stock_level: number;
}

export interface Dashboard {
  today: string;
  timezone: string;
  show_money: boolean;
  is_admin: boolean;
  day_closed_at: string | null;
  today_summary: {
    store_money: number | null;
    store_money_last_week: number | null;
    sales: number;
    sales_last_week: number | null;
    bill_payments: number;
    carrier_money: number | null;
  };
  commission_this_month: { amount: number; payments: number } | null;
  days: DashboardDay[];
  repairs: {
    ready_count: number;
    in_progress: number;
    waiting_parts: number;
    late: number;
    ready: DashboardReadyRepair[];
  } | null;
  bills: { overdue_count: number; due_soon_count: number; accounts: DashboardBillAccount[] } | null;
  low_stock: { count: number; items: DashboardLowStock[] };
  top_products: { name: string; quantity: number; sold: number | null }[];
}
