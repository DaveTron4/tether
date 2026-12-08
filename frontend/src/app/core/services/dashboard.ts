import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { Dashboard } from '../../shared/models/dashboard.interface';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private http = inject(HttpClient);

  get() {
    return this.http.get<Dashboard>(`${environment.apiUrl}/dashboard`);
  }
}
