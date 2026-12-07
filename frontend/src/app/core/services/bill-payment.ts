import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  BillPayment,
  BillPaymentInput,
  Carrier,
  CarrierInput,
  CommissionReport,
  PaymentService,
} from '../../shared/models/billPayment.interface';
import { Subscription } from '../../shared/models/subscription.interface';

export interface BillPaymentFilters {
  from?: string;
  to?: string;
  q?: string;
  clientId?: number;
  subscriptionId?: number;
  missingConfirmation?: boolean;
}

// Carrier bill payments, carriers and payment services. The auth interceptor adds the login token.
@Injectable({ providedIn: 'root' })
export class BillPaymentService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/bill-payments`;

  // ---------- payments ----------

  getPayments(filters: BillPaymentFilters = {}) {
    let params = new HttpParams();
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    if (filters.clientId) params = params.set('client_id', filters.clientId);
    if (filters.subscriptionId) params = params.set('subscription_id', filters.subscriptionId);
    if (filters.missingConfirmation) params = params.set('missing_confirmation', 'true');
    return this.http.get<BillPayment[]>(this.apiUrl, { params });
  }

  getPayment(id: number) {
    return this.http.get<BillPayment>(`${this.apiUrl}/${id}`);
  }

  createPayment(input: BillPaymentInput) {
    return this.http.post<BillPayment>(this.apiUrl, input);
  }

  setConfirmation(id: number, confirmationNumber: string) {
    return this.http.patch<BillPayment>(`${this.apiUrl}/${id}/confirmation`, { confirmation_number: confirmationNumber });
  }

  voidPayment(id: number, reason: string) {
    return this.http.post<BillPayment>(`${this.apiUrl}/${id}/void`, { reason });
  }

  getDue() {
    return this.http.get<Subscription[]>(`${this.apiUrl}/due`);
  }

  getReport(from: string, to: string) {
    return this.http.get<CommissionReport>(`${this.apiUrl}/report`, { params: { from, to } });
  }

  // ---------- setup ----------

  getCarriers(includeInactive = false) {
    return this.http.get<Carrier[]>(`${this.apiUrl}/carriers`, { params: includeInactive ? { all: 'true' } : {} });
  }

  createCarrier(input: CarrierInput) {
    return this.http.post<Carrier>(`${this.apiUrl}/carriers`, input);
  }

  updateCarrier(id: number, changes: CarrierInput) {
    return this.http.put<Carrier>(`${this.apiUrl}/carriers/${id}`, changes);
  }

  getServices(includeInactive = false) {
    return this.http.get<PaymentService[]>(`${this.apiUrl}/services`, { params: includeInactive ? { all: 'true' } : {} });
  }

  createService(name: string) {
    return this.http.post<PaymentService>(`${this.apiUrl}/services`, { name });
  }

  updateService(id: number, changes: { name?: string; is_active?: boolean }) {
    return this.http.put<PaymentService>(`${this.apiUrl}/services/${id}`, changes);
  }
}
