import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  ReminderKind, ReminderOutlook, ReminderPreview, ReminderRunResult, ReminderTemplateInfo, SentReminder,
} from '../../shared/models/reminder.interface';

// Customer reminders: what was sent, what's coming up, and the setup tools (admins).
// The settings themselves are saved with StoreSettingsService.
@Injectable({ providedIn: 'root' })
export class ReminderService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/reminders`;

  list(filters: { client_id?: number; repair_ticket_id?: number; subscription_id?: number; status?: string; kind?: string } = {}) {
    let params = new HttpParams();
    for (const [key, value] of Object.entries(filters)) {
      if (value !== undefined && value !== null && value !== '') params = params.set(key, String(value));
    }
    return this.http.get<SentReminder[]>(this.apiUrl, { params });
  }

  outlook() {
    return this.http.get<ReminderOutlook>(`${this.apiUrl}/outlook`);
  }

  templates() {
    return this.http.get<ReminderTemplateInfo>(`${this.apiUrl}/templates`);
  }

  preview(kind: ReminderKind, subject?: string, body?: string) {
    return this.http.post<ReminderPreview>(`${this.apiUrl}/preview`, { kind, subject, body });
  }

  runNow() {
    return this.http.post<ReminderRunResult>(`${this.apiUrl}/run`, {});
  }

  sendTest(to: string, kind: ReminderKind) {
    return this.http.post<{ status: string; recipient: string; email_mode: string }>(`${this.apiUrl}/test`, { to, kind });
  }

  /** Public: the customer's unsubscribe link */
  unsubscribeStatus(token: string) {
    return this.http.get<{ store_name: string; subscribed: boolean }>(`${environment.apiUrl}/public/unsubscribe`, { params: { token } });
  }

  unsubscribe(token: string) {
    return this.http.post<{ store_name: string; subscribed: boolean }>(`${environment.apiUrl}/public/unsubscribe`, {}, { params: { token } });
  }
}
