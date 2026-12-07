import { ReminderKind, ReminderTemplate } from './reminder.interface';

export interface StoreProfile {
  store_id: string;
  store_name: string;
  contact_email: string | null;
  contact_phone: string | null;
  address_line1: string | null;
  address_city: string | null;
  address_state: string | null;
  address_zip: string | null;
  tax_rate: string;
  currency: string;
}

export interface StoreSettings {
  receipt_paper_width_mm: 58 | 80;
  receipt_footer: string | null;
  payment_methods: string[];
  enabled_modules: Record<'repairs' | 'bill_payments' | 'serialized_inventory' | 'trade_ins', boolean>;
  repair_terms: string | null;
  timezone: string;                  // e.g. America/New_York: "today", due dates and reports use it
  bill_receipt_note: string | null;  // printed on bill payment receipts
  bill_due_soon_days: number;        // how many days before the due date an account shows as "due soon"
  drawer_starting_cash: string;      // cash left in the drawer to start each day
  drawer_start_mode: 'fixed' | 'carry_over'; // start with drawer_starting_cash, or what was left at the last close
  day_close_by: 'anyone' | 'admins'; // who can close the day
  blind_close: boolean;              // staff count the drawer without seeing the expected cash
  // Customer reminders (email)
  reminders_enabled: boolean;
  reminder_bill_due: boolean;
  reminder_bill_due_days: number;    // days before the due date
  reminder_bill_overdue: boolean;
  reminder_bill_overdue_days: number; // days after a missed due date
  reminder_repair_ready: boolean;
  reminder_send_from: number;        // hour (0-23), store's time zone
  reminder_send_until: number;       // hour (1-24)
  reminder_reply_to: string | null;  // where replies go; the store's contact email when empty
  reminder_templates: Partial<Record<ReminderKind, Partial<ReminderTemplate>>>;
  brand_primary: string;              // the store's colors (#RRGGBB)
  brand_accent: string;
  brand_alert: string;
  updated_at: string;
  store: StoreProfile;
}
