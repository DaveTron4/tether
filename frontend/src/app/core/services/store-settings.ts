import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, tap, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StoreSettings } from '../../shared/models/storeSettings.interface';

// Store settings and profile (payment methods, receipt width, store address...).
// Loaded once and cached; call refresh() after changing them.
@Injectable({ providedIn: 'root' })
export class StoreSettingsService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/settings`;
  private request$: Observable<StoreSettings> | null = null;

  settings = signal<StoreSettings | null>(null);

  load(): Observable<StoreSettings> {
    const cached = this.settings();
    if (cached) return of(cached);
    this.request$ ??= this.http.get<StoreSettings>(this.apiUrl).pipe(
      tap((s) => this.settings.set(s)),
      shareReplay(1)
    );
    return this.request$;
  }

  refresh() {
    this.settings.set(null);
    this.request$ = null;
    return this.load();
  }

  /** tax_rate is a fraction (0.08 for 8%) */
  update(changes: Partial<Omit<StoreSettings, 'store' | 'updated_at' | 'drawer_starting_cash'>> & { store?: Partial<StoreSettings['store']>; tax_rate?: number; drawer_starting_cash?: number }) {
    return this.http.put<StoreSettings>(this.apiUrl, changes).pipe(tap((s) => this.settings.set(s)));
  }

  /** Call on logout so the next store's settings are loaded fresh */
  clear() {
    this.settings.set(null);
    this.request$ = null;
  }
}
