import { HttpErrorResponse } from '@angular/common/http';
import { ReportingErrorHandler, isOutdatedPageError } from './error-reporter';

describe('ReportingErrorHandler', () => {
  it('recognizes a page left open across a deploy', () => {
    expect(isOutdatedPageError('TypeError: Failed to fetch dynamically imported module: https://x/chunk-ABC.js')).toBe(true);
    expect(isOutdatedPageError('TypeError: Importing a module script failed.')).toBe(true);
    expect(isOutdatedPageError('TypeError: x is undefined')).toBe(false);
  });

  it('still logs errors to the console, including failed API calls', () => {
    const handler = new ReportingErrorHandler();
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    handler.handleError(new HttpErrorResponse({ status: 500 }));
    handler.handleError(new Error('boom'));
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });
});
