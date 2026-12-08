import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import {
  PaymentInput,
  RepairIntakeInput,
  RepairStatus,
  RepairTicket,
  RepairTicketDetail,
  RepairUpdateInput,
  Technician,
} from '../../shared/models/repair.interface';

// The auth interceptor adds the login token to every request.
@Injectable({ providedIn: 'root' })
export class RepairService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/repairs`;

  getRepairs(filters: { status?: RepairStatus[]; active?: boolean; clientId?: number; q?: string } = {}) {
    let params = new HttpParams();
    if (filters.status?.length) params = params.set('status', filters.status.join(','));
    if (filters.active) params = params.set('active', 'true');
    if (filters.clientId) params = params.set('client_id', filters.clientId);
    if (filters.q?.trim()) params = params.set('q', filters.q.trim());
    return this.http.get<RepairTicket[]>(this.apiUrl, { params });
  }

  getRepairsByClientId(clientId: number) {
    return this.getRepairs({ clientId });
  }

  getRepair(id: number) {
    return this.http.get<RepairTicketDetail>(`${this.apiUrl}/${id}`);
  }

  getTechnicians() {
    return this.http.get<Technician[]>(`${this.apiUrl}/technicians`);
  }

  createRepair(intake: RepairIntakeInput) {
    return this.http.post<{ ticket: RepairTicketDetail }>(this.apiUrl, intake);
  }

  updateRepair(id: number, changes: RepairUpdateInput) {
    return this.http.put<RepairTicketDetail>(`${this.apiUrl}/${id}`, changes);
  }

  changeStatus(id: number, status: RepairStatus, note?: string) {
    return this.http.post<RepairTicketDetail>(`${this.apiUrl}/${id}/status`, { status, note });
  }

  addPart(id: number, productId: number, quantity = 1) {
    return this.http.post<RepairTicketDetail>(`${this.apiUrl}/${id}/parts`, { product_id: productId, quantity });
  }

  removePart(id: number, partId: number) {
    return this.http.delete<RepairTicketDetail>(`${this.apiUrl}/${id}/parts/${partId}`);
  }

  takePayment(id: number, payment: PaymentInput) {
    return this.http.post<{ ticket: RepairTicketDetail }>(`${this.apiUrl}/${id}/payments`, payment);
  }

  refund(id: number, refund: PaymentInput & { reason?: string }) {
    return this.http.post<RepairTicketDetail>(`${this.apiUrl}/${id}/refunds`, refund);
  }

  pickUp(id: number, options: { payment?: PaymentInput; allow_balance?: boolean }) {
    return this.http.post<{ ticket: RepairTicketDetail }>(`${this.apiUrl}/${id}/pickup`, options);
  }
}
