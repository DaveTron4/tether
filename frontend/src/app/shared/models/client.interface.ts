// client.model.ts
export interface Client {
  id?: number;
  tenant_id?: string;

  full_name: string;
  phone_number?: string;
  email?: string;
  zip_code?: string;
  notes?: string;

  status?: 'Active' | 'Inactive' | 'Debt';

  last_visit?: string;
  created_at?: string;

  // Reminder consent: the customer agreed to get reminders (and when). Text consent is recorded for later.
  email_opt_in?: boolean;
  email_opt_in_at?: string | null;
  sms_opt_in?: boolean;
  sms_opt_in_at?: string | null;
  consent_source?: 'store' | 'unsubscribe_link' | null;
}