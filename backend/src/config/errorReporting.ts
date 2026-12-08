import * as Sentry from '@sentry/node';

// ==========================================
// Error alerts (Sentry)
// ==========================================
// With SENTRY_DSN set, unexpected server errors and errors in staff's browsers are sent to Sentry, which
// emails us about each new problem. Without it, errors are only printed to the server log (development).
//
// Privacy: no request bodies, headers, cookies or query strings, no console output, and no names or
// emails. Only the store's id and the login's id, to find the problem in our own database.
//
//   SENTRY_DSN          the project's DSN (Sentry → Settings → Projects → Client Keys)
//   SENTRY_ENVIRONMENT  e.g. production or staging (default: NODE_ENV)

let enabled = false;

const withoutQuery = (url: string) => url.split('?')[0]!.split('#')[0]!;

export const errorReportingEnabled = () => enabled;

export const initErrorReporting = () => {
    const dsn = process.env.SENTRY_DSN;
    if (!dsn) return;
    Sentry.init({
        dsn,
        environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
        release: process.env.RENDER_GIT_COMMIT || undefined,
        tracesSampleRate: 0,
        // Local variables in stack frames could hold passwords or PINs
        includeLocalVariables: false,
        integrations: (defaults) => defaults.filter((i) => !i.name.startsWith('LocalVariables')),
        beforeBreadcrumb: (crumb) => {
            if (crumb.category === 'console') return null;
            if (typeof crumb.data?.url === 'string') crumb.data.url = withoutQuery(crumb.data.url);
            return crumb;
        },
        beforeSend: (event) => {
            if (event.request) {
                delete event.request.data;
                delete event.request.cookies;
                delete event.request.headers;
                delete event.request.query_string;
                if (event.request.url) event.request.url = withoutQuery(event.request.url);
            }
            delete event.user;
            delete event.server_name;
            for (const ex of event.exception?.values ?? []) {
                for (const frame of ex.stacktrace?.frames ?? []) delete frame.vars;
            }
            return event;
        },
    });
    enabled = true;
    console.log('🛎️  Error alerts on (Sentry)');
};

export type ErrorContext = {
    tenantId?: string | undefined;
    userId?: number | undefined;
    /** e.g. "POST /api/sales" */
    route?: string | undefined;
    source?: 'server' | 'browser' | 'scheduler' | undefined;
    extra?: Record<string, unknown> | undefined;
};

/** Sends one error to Sentry (if set up). Never throws. */
export const reportError = (err: unknown, context: ErrorContext = {}) => {
    if (!enabled) return;
    try {
        Sentry.withScope((scope) => {
            scope.setTag('source', context.source ?? 'server');
            if (context.tenantId) scope.setTag('store', context.tenantId);
            if (context.userId) scope.setTag('login', String(context.userId));
            if (context.route) scope.setTag('route', context.route);
            if (context.extra) scope.setExtras(context.extra);
            Sentry.captureException(err instanceof Error ? err : new Error(String(err)));
        });
    } catch {
        // Reporting must never break the request
    }
};

/** console.error, and report it. For catch blocks that answer 500. */
export const logError = (message: string, err?: unknown, context: ErrorContext = {}) => {
    console.error(message, err ?? '');
    reportError(err ?? new Error(message), { ...context, extra: { message, ...context.extra } });
};

/** Sends what's waiting before the process exits */
export const flushErrors = async () => {
    if (enabled) await Sentry.flush(2000);
};
