import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs/operators';
import { AuthResponse } from '../../shared/models/authResponse.interface';
import { environment } from '../../../environments/environment';
import { PlanService } from './plan';
import { StoreSettingsService } from './store-settings';

const STORE_ID_KEY = 'tether_store_id';

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private http = inject(HttpClient);
  private router = inject(Router);
  private planService = inject(PlanService);
  private storeSettings = inject(StoreSettingsService);
  
  private apiUrl = `${environment.apiUrl}/auth`;

  currentUser = signal<AuthResponse['user'] | null>(this.getUserFromStorage());

  // ==========================================================
  // LOGIN METHOD
  // ==========================================================
  login(credentials: { storeId: string; username: string; password: string }) {
    const storeId = credentials.storeId.trim().toLowerCase();
    const payload = {
      subdomain: storeId,
      username: credentials.username,
      password: credentials.password,
    };

    return this.http.post<AuthResponse>(`${this.apiUrl}/login`, payload).pipe(
      tap((response) => {
        localStorage.setItem('tether_token', response.token);
        
        localStorage.setItem('tether_user', JSON.stringify(response.user));

        // Remember the Store ID on this device so staff only type it once
        this.saveStoreId(storeId);

        this.currentUser.set(response.user);

        const returnUrl = this.router.routerState.snapshot.root.queryParams['returnUrl'] || '/inventory';
        this.router.navigateByUrl(returnUrl);
      })
    );
  }

  // ==========================================================
  // LOGOUT METHOD
  // ==========================================================
  logout() {

    localStorage.removeItem('tether_token');
    localStorage.removeItem('tether_user');

    this.currentUser.set(null);
    this.planService.clear();
    this.storeSettings.clear();

    this.router.navigate(['/login']);
  }

  // ==========================================================
  // HELPER: AM I LOGGED IN?
  // ==========================================================
  isLoggedIn(): boolean {

    return !!localStorage.getItem('tether_token');
  }

  // ==========================================================
  // Register Method
  // ==========================================================
  register(data: { username: string; password: string; fullName?: string; tenant_id?: string; role?: string }) {
    return this.http.post<{ id: number; username: string; full_name: string; role: string; tenant_id: string }>(`${this.apiUrl}/register`, data);
  }
  // ==========================================================

  // =========================================================
  // Store ID remembered on this device (kept after logout)
  // =========================================================
  getSavedStoreId(): string {
    try {
      return localStorage.getItem(STORE_ID_KEY) ?? '';
    } catch {
      return '';
    }
  }

  private saveStoreId(storeId: string) {
    try {
      localStorage.setItem(STORE_ID_KEY, storeId);
    } catch {
      // Storage unavailable (e.g. private mode): staff just type it again next time
    }
  }

  // =========================================================
  // HELPER: Get User from Local Storage
  // ==========================================================
  private getUserFromStorage() {
    const user = localStorage.getItem('tether_user');
    return user ? JSON.parse(user) : null;
  }

  // =========================================================
  // HELPER: Get Authenticated User
  // =========================================================
  getAuthenticatedUser() {
    return this.currentUser();
  }
}