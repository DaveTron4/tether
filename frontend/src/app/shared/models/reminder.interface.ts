// Customer reminders (email). See backend services/reminder.service.ts.
export type ReminderKind = 'bill_due' | 'bill_overdue' | 'repair_ready';

export interface ReminderTemplate {
  subject: string;
  body: string;
}

export interface ReminderTemplateInfo {
  kinds: ReminderKind[];
  defaults: Record<ReminderKind, ReminderTemplate>;
  placeholders: Record<ReminderKind, Record<string, string>>;
  /** smtp: really sent; log: only written to the server log (development); off: email isn't set up */
  email_mode: 'smtp' | 'log' | 'off';
}

/** A reminder that went out (or failed) */
export interface SentReminder {
  id: number;
  kind: ReminderKind | 'test';
  channel: 'email' | 'sms';
  client_id: number | null;
  client_name: string | null;
  subscription_id: number | null;
  repair_ticket_id: number | null;
  recipient: string;
  subject: string;
  body: string;
  status: 'sending' | 'sent' | 'failed';
  error: string | null;
  attempts: number;
  created_at: string;
  sent_at: string | null;
  sent_by_name: string | null;
}

/** waiting: will go out at the next run; not_opted_in / no_email: can't be sent */
export type OutlookState = 'waiting' | 'sending' | 'sent' | 'failed' | 'not_opted_in' | 'no_email';

export interface OutlookItem {
  kind: ReminderKind;
  client_id: number;
  client_name: string;
  email: string | null;
  subscription_id: number | null;
  repair_ticket_id: number | null;
  about: string;
  state: OutlookState;
  sent_at: string | null;
  error: string | null;
}

export interface ReminderOutlook {
  enabled: boolean;
  in_send_window: boolean;
  email_mode: ReminderTemplateInfo['email_mode'];
  items: OutlookItem[];
}

export interface ReminderPreview {
  kind: ReminderKind;
  subject: string;
  text: string;
  html: string;
  reply_to: string | null;
}

export interface ReminderRunResult {
  sent: number;
  failed: number;
  skipped?: string;
}

export const REMINDER_LABELS: Record<ReminderKind | 'test', string> = {
  bill_due: 'Bill due soon',
  bill_overdue: 'Bill overdue',
  repair_ready: 'Repair ready',
  test: 'Test',
};
