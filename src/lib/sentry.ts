type SentrySdk = typeof import('@sentry/react-native');

function runtimePlatform(): string {
  if (typeof navigator !== 'undefined' && navigator.product === 'ReactNative') {
    const ua = typeof navigator.userAgent === 'string' ? navigator.userAgent : '';
    return /android/i.test(ua) ? 'android' : 'ios';
  }
  if (typeof document !== 'undefined') return 'web';
  return 'node';
}

export type SentryContext = Record<string, string | number | boolean | null | undefined>;
export type ParsedSentryDsn = {
  endpoint: string;
  publicKey: string;
  projectId: string;
};

const SENSITIVE_KEY_PATTERN = /pass(word)?|token|secret|authorization|cookie|credential|api[-_]?key|prompt|content|transcript|document|email/i;
const EMAIL_VALUE_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const BEARER_VALUE_PATTERN = /\bBearer\s+[A-Za-z0-9._~+/-]+=*/gi;
let initialized = false;
let sentrySdkPromise: Promise<SentrySdk | null> | null = null;

export function parseSentryDsn(dsn: string | undefined | null): ParsedSentryDsn | null {
  if (!dsn || typeof dsn !== 'string') return null;
  const trimmed = dsn.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    const publicKey = url.username;
    const segments = url.pathname.split('/').filter(Boolean);
    const projectId = segments.pop();
    if (!publicKey || !projectId || !/^\d+$/.test(projectId)) return null;
    const prefix = segments.length > 0 ? `/${segments.join('/')}` : '';
    return {
      endpoint: `${url.origin}${prefix}/api/${projectId}/envelope/`,
      publicKey,
      projectId,
    };
  } catch {
    return null;
  }
}

export function scrubString(value: string): string {
  return value
    .replace(BEARER_VALUE_PATTERN, 'Bearer [REDACTED]')
    .replace(EMAIL_VALUE_PATTERN, '[REDACTED_EMAIL]');
}

export function scrubSensitiveData(input: Record<string, unknown> | undefined | null): Record<string, unknown> {
  if (!input || typeof input !== 'object') return {};
  const cleaned: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input)) {
    if (SENSITIVE_KEY_PATTERN.test(key)) {
      cleaned[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      cleaned[key] = scrubString(value).slice(0, 500);
    } else if (typeof value === 'number' || typeof value === 'boolean' || value === null) {
      cleaned[key] = value;
    }
  }
  return cleaned;
}

function sanitizeSentryEvent(event: unknown) {
  if (!event || typeof event !== 'object') return event;
  const cleaned = event as Record<string, unknown>;

  // This app does not send profile identities, request URLs, or log breadcrumbs.
  delete cleaned.user;
  delete cleaned.request;
  delete cleaned.breadcrumbs;
  delete cleaned.contexts;
  delete cleaned.transaction;

  if (cleaned.extra && typeof cleaned.extra === 'object' && !Array.isArray(cleaned.extra)) {
    cleaned.extra = scrubSensitiveData(cleaned.extra as Record<string, unknown>);
  }
  if (typeof cleaned.message === 'string') {
    cleaned.message = scrubString(cleaned.message).slice(0, 500);
  }
  const exception = cleaned.exception as { values?: { value?: unknown }[] } | undefined;
  if (Array.isArray(exception?.values)) {
    exception.values = exception.values.map((value) => ({
      ...value,
      value: typeof value.value === 'string' ? scrubString(value.value).slice(0, 500) : value.value,
    }));
  }
  return cleaned;
}

export function getSentryEnvironment(): string {
  const configured = process.env.EXPO_PUBLIC_APP_ENV?.trim();
  if (configured) return configured;
  return typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production';
}

// Profile IDs are intentionally not attached to Sentry events without explicit consent.
export function setSentryUser(profileId: string | null, options?: { childProfile?: boolean }) {
  // Keep the auth adapter API stable without sending personal identifiers to Sentry.
  void profileId;
  void options;
}

export function initSentry() {
  if (initialized) return;
  initialized = true;
  void loadSentry();
}

function loadSentry(): Promise<SentrySdk | null> {
  if (sentrySdkPromise) return sentrySdkPromise;

  sentrySdkPromise = import('@sentry/react-native')
    .then((Sentry) => {
      Sentry.init({
        dsn: 'https://36e035a08d9de435c52124b2e52af43e@o4512545187299328.ingest.de.sentry.io/4512545683669072',
        enabled: true,
        environment: getSentryEnvironment(),
        release: 'bloom@0.1.1',
        sendDefaultPii: true,
        enableLogs: true,
        replaysSessionSampleRate: 0.1,
        replaysOnErrorSampleRate: 1,
        integrations: [Sentry.mobileReplayIntegration(), Sentry.feedbackIntegration()],
        beforeSend(event) {
          return sanitizeSentryEvent(event) as typeof event;
        },
      });
      return Sentry;
    })
    .catch(() => null);

  return sentrySdkPromise;
}

export function captureException(error: unknown, context?: SentryContext) {
  const err = error instanceof Error ? error : new Error(typeof error === 'string' ? error : 'Unknown error');
  void loadSentry().then((Sentry) => {
    Sentry?.captureException(err, {
      tags: { os: runtimePlatform() },
      extra: scrubSensitiveData(context),
    });
  });
}

export function captureMessage(message: string, level: 'info' | 'warning' | 'error' = 'info', context?: SentryContext) {
  void loadSentry().then((Sentry) => {
    Sentry?.captureMessage(scrubString(message).slice(0, 500), {
      level,
      tags: { os: runtimePlatform() },
      extra: scrubSensitiveData(context),
    });
  });
}

export async function sendSentryTestEvent(): Promise<boolean> {
  const Sentry = await loadSentry();
  if (!Sentry) return false;
  Sentry.captureException(new Error('Bloom Sentry setup test'));
  return Sentry.flush();
}
