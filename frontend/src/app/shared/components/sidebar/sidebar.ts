import { Component, inject, computed } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';

import { AuthService } from '../../../core/services/auth';
import { PlanService } from '../../../core/services/plan';
import { StoreSettingsService } from '../../../core/services/store-settings';

import  { LucideAngularModule, Home, Users, Box, Wrench, UserPlus, Receipt, ShoppingCart, Package, Calculator, Bell, LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';
@Component({
  selector: 'app-sidebar',
  imports: [ RouterLink, 
    CommonModule, 
    LucideAngularModule
  ],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.css',
  providers: [
    {
      provide: LUCIDE_ICONS,
      multi: true,
      useValue: new LucideIconProvider({ Home, Users, Box, Wrench, UserPlus, Receipt, ShoppingCart, Package, Calculator, Bell })
    }
  ]
})
export class Sidebar {
  private authService = inject(AuthService);
  private planService = inject(PlanService);
  private settingsService = inject(StoreSettingsService);

  constructor() {
    // The store can switch modules off; settings are cached, so this is one request per login
    this.settingsService.load().subscribe({ error: () => undefined });
  }

  isAdminOrAbove = computed(() => {
    const user = this.authService.currentUser();
    return user?.role === 'admin' || user?.role === 'superadmin';
  });

  canAccessRepairs = computed(() =>
    this.planService.loaded() && this.planService.canAccess('repairs')
  );

  // Allowed by the plan, and not switched off in the store's settings
  canAccessBills = computed(() =>
    this.planService.loaded() && this.planService.canAccess('subscriptions') &&
    (this.settingsService.settings()?.enabled_modules?.bill_payments ?? true)
  );

  expanded = false;
  private hoverTimer: any = null;

  onMouseEnter() {
      this.clearTimer();
      this.hoverTimer = setTimeout(() => (this.expanded = true), 2000);
  }

  onMouseLeave() {
      this.clearTimer();
      this.expanded = false;
  }

  onFocus() {
      // optional: treat keyboard focus like hover (start timer)
      this.clearTimer();
      this.hoverTimer = setTimeout(() => (this.expanded = true), 2000);
  }

  onBlur() {
      this.clearTimer();
      this.expanded = false;
  }

  private clearTimer() {
      if (this.hoverTimer) {
          clearTimeout(this.hoverTimer);
          this.hoverTimer = null;
      }
  }
}
