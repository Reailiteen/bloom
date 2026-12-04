import * as Sentry from '@sentry/deno';

const SENSITIVE_KEY = /pass(word)?|token|secret|authorization|cookie|credential|api[-_]?key|prompt|content|email/i;
const EMAIL_VALUE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_VALUE = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;
const dsn = Deno.env.get('BLOOM_SENTRY_DSN')?.trim();

function scrub(value: string): string {
  return value
    .replace(BEARER_VALUE, 'Bearer [REDACTED]')
    .replace(EMAIL_VALUE, '[REDACTED_EMAIL]')
    .slice(0, 500);
}

function scrubExtra(input: Record<string, unknown> | undefined): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  if (!input) return cleaned;
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY.test(key)) {
      cleaned[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      cleaned[key] = scrub(value);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

function sanitizeEvent(event: Sentry.ErrorEvent): Sentry.ErrorEvent {
  delete event.user;
  delete event.request;
  delete event.breadcrumbs;
  delete event.contexts;
  delete event.transaction;
  delete event.logentry;
  event.extra = scrubExtra(event.extra);
  if (event.message) event.message = scrub(event.message);
  if (event.tags) {
    event.tags = Object.fromEntries(
      Object.entries(event.tags)
        .filter(([key]) => !SENSITIVE_KEY.test(key))
        .map(([key, value]) => [key, typeof value === 'string' ? scrub(value) : value]),
    );
  }
  if (event.exception?.values) {
    event.exception.values = event.exception.values.map((value) => ({
      ...value,
      value: typeof value.value === 'string' ? scrub(value.value) : value.value,
    }));
  }
  return event;
}

if (dsn) {
  Sentry.init({
    dsn,
    environment: Deno.env.get('BLOOM_BILLING_ENVIRONMENT')?.trim() || 'production',
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: false,
      httpBodies: [],
      urlQueryParams: false,
      graphQL: { document: false, variables: false },
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      queues: false,
      stackFrameVariables: false,
      frameContextLines: 0,
    },
    beforeSend(event) {
      return sanitizeEvent(event);
    },
  });
}

function captureEdgeException(functionName: string, error: unknown, extra?: Record<string, unknown>) {
  Sentry.withScope((scope) => {
    scope.setTag('edge_function', functionName);
    const action = extra?.action;
    if (typeof action === 'string' && action && !SENSITIVE_KEY.test(action)) {
      scope.setTag('action', scrub(action));
    }
    Sentry.captureException(error);
  });
}

export function captureEdgeErrors<Args extends unknown[]>(
  functionName: string,
  handler: (...args: Args) => Response | Promise<Response>,
): (...args: Args) => Promise<Response> {
  return async (...args) => {
    try {
      return await handler(...args);
    } catch (error) {
      captureEdgeException(functionName, error);
      await Sentry.flush(2500);
      throw error;
    }
  };
}

export async function reportEdgeException(functionName: string, error: unknown, extra?: Record<string, unknown>): Promise<void> {
  captureEdgeException(functionName, error, extra);
  await Sentry.flush(2500);
}
