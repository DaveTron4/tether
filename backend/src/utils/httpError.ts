// An error caused by the request itself (bad input, not enough stock...).
// Services throw it; controllers send its status and message to the browser.
// Anything else is unexpected: logged, and answered with a generic 500.
export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export const isPositiveInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) > 0;
