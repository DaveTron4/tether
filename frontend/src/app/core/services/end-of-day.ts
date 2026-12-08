import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { BlindDayReport, DayCloseInput, DayCloseRow, DayReport } from '../../shared/models/endOfDay.interface';

// End of day: the day's money and closing the cash drawer.
@Injectable({ providedIn: 'root' })
export class EndOfDayService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/end-of-day`;

  /** A day ('YYYY-MM-DD' in the store's time zone); today when left out */
  getDay(day?: string) {
    const params = day ? new HttpParams().set('day', day) : undefined;
    return this.http.get<DayReport | BlindDayReport>(this.apiUrl, { params });
  }

  closeDay(input: DayCloseInput) {
    return this.http.post<DayReport | BlindDayReport>(`${this.apiUrl}/close`, input);
  }

  /** Closed days (admins), the last 31 days by default */
  getHistory(from?: string, to?: string) {
    let params = new HttpParams();
    if (from) params = params.set('from', from);
    if (to) params = params.set('to', to);
    return this.http.get<DayCloseRow[]>(`${this.apiUrl}/history`, { params });
  }
}
