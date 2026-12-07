import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { RefundInput, SaleDetail, SaleInput, SaleRow } from '../../shared/models/sale.interface';

// Checkout and sales history. Refunds are admin-only on the server.
@Injectable({ providedIn: 'root' })
export class SaleService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/sales`;

  checkout(input: SaleInput) {
    return this.http.post<{ message: string; sale: SaleDetail }>(this.apiUrl, input);
  }

  /** A day ('YYYY-MM-DD', in the store's time zone) or a search across all days */
  getSales(filters: { from?: string; to?: string; q?: string; clientId?: number } = {}) {
    let params = new HttpParams();
    if (filters.from) params = params.set('from', filters.from);
    if (filters.to) params = params.set('to', filters.to);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    if (filters.clientId) params = params.set('client_id', filters.clientId);
    return this.http.get<SaleRow[]>(this.apiUrl, { params });
  }

  getSale(id: number) {
    return this.http.get<SaleDetail>(`${this.apiUrl}/${id}`);
  }

  refund(id: number, input: RefundInput) {
    return this.http.post<SaleDetail>(`${this.apiUrl}/${id}/refund`, input);
  }
}
