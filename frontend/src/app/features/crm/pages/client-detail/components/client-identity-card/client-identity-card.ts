import { Component, Input, Output, inject, OnChanges, SimpleChanges, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';

// Icons
import { LucideAngularModule, User, Mail, Phone, Calendar, LUCIDE_ICONS, LucideIconProvider } from 'lucide-angular';

// Components
import { ClientTabs } from '../client-tabs/client-tabs';

// Interfaces & Services
import { Client } from '../../../../../../shared/models/client.interface';
import { ClientSummary } from '../../../../../../shared/models/clientSummary.interface';
import { ClientService } from '../../../../../../core/services/client';
import { ReminderService } from '../../../../../../core/services/reminder';
import { REMINDER_LABELS, SentReminder } from '../../../../../../shared/models/reminder.interface';

@Component({
  selector: 'app-client-identity-card',
  imports: [CommonModule, ClientTabs, LucideAngularModule],
  templateUrl: './client-identity-card.html',
  styleUrl: './client-identity-card.css',
  providers: [
    {
      provide: LUCIDE_ICONS,
      multi: true,
      useValue: new LucideIconProvider({ User, Mail, Phone, Calendar })
    }
  ]
})
export class ClientIdentityCard implements OnChanges {
  @Input() client: Client | null = null;

  private clientService = inject(ClientService);
  private reminderService = inject(ReminderService);
  private cdr = inject(ChangeDetectorRef);

  summary: ClientSummary | null = null;
  loading = false;

  // Reminders
  labels = REMINDER_LABELS;
  reminders: SentReminder[] = [];
  newEmail = '';
  savingConsent = false;
  consentError: string | null = null;

  ngOnChanges(changes: SimpleChanges) {
    if (changes['client'] && this.client?.id) {
      this.loadClientSummary();
      this.loadReminders();
    }
  }

  private loadReminders() {
    if (!this.client?.id) return;
    this.reminderService.list({ client_id: this.client.id }).subscribe({
      next: (rows) => {
        this.reminders = rows.slice(0, 5);
        this.cdr.detectChanges();
      },
      error: () => (this.reminders = []),
    });
  }

  /** Staff record whether the customer wants email reminders (asking for an email if there's none) */
  setConsent(on: boolean) {
    if (!this.client?.id) return;
    const email = this.newEmail.trim();
    if (on && !this.client.email && !email) {
      this.consentError = 'Enter the customer\'s email first.';
      return;
    }
    this.savingConsent = true;
    this.consentError = null;
    this.clientService
      .updateConsent(this.client.id, { email_opt_in: on, ...(on && !this.client.email ? { email } : {}) })
      .subscribe({
        next: (updated) => {
          this.client = { ...this.client!, ...updated };
          this.savingConsent = false;
          this.newEmail = '';
          this.cdr.detectChanges();
        },
        error: (err) => {
          this.savingConsent = false;
          this.consentError = err?.error?.error ?? 'Could not save.';
          this.cdr.detectChanges();
        },
      });
  }

  private loadClientSummary() {
    if (!this.client?.id) return;
    
    this.loading = true;
    this.clientService.getClientSummary(this.client.id).subscribe({
      next: (summary) => {
        this.summary = summary;
        this.loading = false;
        this.cdr.detectChanges(); // Force Angular to update the view
      },
      error: (error) => {
        console.error('Error loading client summary:', error);
        this.loading = false;
        this.cdr.detectChanges(); // Force update even on error
      }
    });
  }
}
