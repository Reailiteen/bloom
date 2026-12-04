const SENSITIVE_KEY_PATTERN = /pass(word)?|token|secret|authorization|cookie|credential|api[-_]?key|prompt|content|transcript|document|email/i;
const EMAIL_VALUE_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_VALUE_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;

export const sentryDataCollection = {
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
};

function scrubString(value: string) {
  return value
    .replace(BEARER_VALUE_PATTERN, 'Bearer [REDACTED]')
    .replace(EMAIL_VALUE_PATTERN, '[REDACTED_EMAIL]')
    .slice(0, 500);
}

function scrubExtra(input: Record<string, unknown>) {
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      cleaned[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      cleaned[key] = scrubString(value);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

export function sanitizeSentryEvent(event: unknown) {
  if (!event || typeof event !== 'object') return event;
  const cleaned = event as {
    user?: unknown;
    request?: unknown;
    breadcrumbs?: unknown;
    contexts?: unknown;
    transaction?: unknown;
    extra?: Record<string, unknown>;
    message?: unknown;
    tags?: Record<string, string>;
    exception?: { values?: Array<{ value?: unknown }> };
  };

  delete cleaned.user;
  delete cleaned.request;
  delete cleaned.breadcrumbs;
  delete cleaned.contexts;
  delete cleaned.transaction;

  if (cleaned.extra) cleaned.extra = scrubExtra(cleaned.extra);
  if (typeof cleaned.message === 'string') cleaned.message = scrubString(cleaned.message);
  if (cleaned.tags) {
    cleaned.tags = Object.fromEntries(
      Object.entries(cleaned.tags)
        .filter(([key]) => !SENSITIVE_KEY_PATTERN.test(key))
        .map(([key, value]) => [key, scrubString(value)]),
    );
  }
  if (cleaned.exception?.values) {
    cleaned.exception.values = cleaned.exception.values.map((value) => ({
      ...value,
      value: typeof value.value === 'string' ? scrubString(value.value) : value.value,
    }));
  }
  return cleaned;
}
