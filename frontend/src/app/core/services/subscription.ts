import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { Subscription, SubscriptionInput } from '../../shared/models/subscription.interface';

// Customer carrier accounts. The auth interceptor adds the login token.
@Injectable({ providedIn: 'root' })
export class SubscriptionService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/subscriptions`;

  getClientSubscriptions(clientId: number, includeInactive = true) {
    let params = new HttpParams().set('client_id', clientId);
    if (includeInactive) params = params.set('include_inactive', 'true');
    return this.http.get<Subscription[]>(this.apiUrl, { params });
  }

  /** Search by customer name, phone or account number */
  search(q: string) {
    return this.http.get<Subscription[]>(this.apiUrl, { params: { q } });
  }

  getSubscription(id: number) {
    return this.http.get<Subscription>(`${this.apiUrl}/${id}`);
  }

  getPin(id: number) {
    return this.http.get<{ pin: string | null }>(`${this.apiUrl}/${id}/pin`);
  }

  createSubscription(input: SubscriptionInput) {
    return this.http.post<Subscription>(this.apiUrl, input);
  }

  updateSubscription(id: number, changes: SubscriptionInput) {
    return this.http.put<Subscription>(`${this.apiUrl}/${id}`, changes);
  }
}
