import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, of, tap, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { StoreSettings } from '../../shared/models/storeSettings.interface';
import { BrandingService } from './branding';

// Store settings and profile (payment methods, receipt width, store address...).
// Loaded once and cached; call refresh() after changing them.
@Injectable({ providedIn: 'root' })
export class StoreSettingsService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/settings`;
  private request$: Observable<StoreSettings> | null = null;
  private branding = inject(BrandingService);

  settings = signal<StoreSettings | null>(null);

  /** Keeps the cache and the app's colors in step with the store's settings */
  private setSettings(s: StoreSettings) {
    this.settings.set(s);
    this.branding.apply({ primary: s.brand_primary, accent: s.brand_accent, alert: s.brand_alert });
  }

  load(): Observable<StoreSettings> {
    const cached = this.settings();
    if (cached) return of(cached);
    this.request$ ??= this.http.get<StoreSettings>(this.apiUrl).pipe(
      tap((s) => this.setSettings(s)),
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
    return this.http.put<StoreSettings>(this.apiUrl, changes).pipe(tap((s) => this.setSettings(s)));
  }

  /** Call on logout so the next store's settings are loaded fresh */
  clear() {
    this.settings.set(null);
    this.request$ = null;
  }
}
