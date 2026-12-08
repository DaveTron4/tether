import { Injectable } from '@angular/core';

// Prints a page of this app (e.g. a claim slip) without opening a new window.
// The page is loaded in a hidden iframe; with ?autoprint=1 it calls window.print() itself once its data is shown.
// Tip for the store's counter PC: start Chrome with --kiosk-printing to skip the print dialog.
@Injectable({ providedIn: 'root' })
export class PrintService {
  private frame: HTMLIFrameElement | null = null;

  printRepairSlip(ticketId: number) {
    this.printUrl(`/print/repairs/${ticketId}?autoprint=1`);
  }

  printBillReceipt(paymentId: number) {
    this.printUrl(`/print/bill-payments/${paymentId}?autoprint=1`);
  }

  printSaleReceipt(saleId: number) {
    this.printUrl(`/print/sales/${saleId}?autoprint=1`);
  }

  printEndOfDay(day: string) {
    this.printUrl(`/print/end-of-day/${day}?autoprint=1`);
  }

  /** Product labels: [product id, how many] pairs; skip = labels already used on a sheet */
  printLabels(items: Array<[number, number]>, skip = 0, format?: string) {
    this.printUrl(`/print/labels?${labelQuery(items, skip)}${format ? `&format=${format}` : ''}&autoprint=1`);
  }

  private printUrl(url: string) {
    // Only one print frame at a time: drop the previous one
    if (this.frame) this.frame.parentNode?.removeChild(this.frame);

    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    // Off-screen but still laid out, so the browser renders it for printing
    Object.assign(frame.style, { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' });
    frame.src = url;
    document.body.appendChild(frame);
    this.frame = frame;
  }
}

/** items=12x3,15x1 (product 12, 3 labels; product 15, 1 label) */
export const labelQuery = (items: Array<[number, number]>, skip = 0) =>
  `items=${items.filter(([, n]) => n > 0).map(([id, n]) => `${id}x${n}`).join(',')}` + (skip > 0 ? `&skip=${skip}` : '');
