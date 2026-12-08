import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';

export type ImportRowResult = { row: number; status: 'new' | 'updated' | 'skipped' | 'error'; message: string };
export type ImportResult = {
  dry_run: boolean;
  counts: { new: number; updated: number; skipped: number; error: number };
  rows: ImportRowResult[];
  unknown_carriers?: string[];
};
export type ImportOptions = { update_existing?: boolean; make_barcodes?: boolean };

/** The most rows one import takes (the server checks too) */
export const MAX_IMPORT_ROWS = 5000;

@Injectable({ providedIn: 'root' })
export class ImportService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/import`;

  /** dryRun: check every row and say what would happen, saving nothing */
  run(kind: 'products' | 'customers', rows: Record<string, string>[], dryRun: boolean, options: ImportOptions = {}) {
    return this.http.post<ImportResult>(`${this.apiUrl}/${kind}`, { rows, dry_run: dryRun, ...options });
  }
}
