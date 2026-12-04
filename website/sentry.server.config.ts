import * as Sentry from '@sentry/nextjs';
import { sanitizeSentryEvent, sentryDataCollection } from './lib/sentry-privacy';

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN?.trim();

Sentry.init({
  dsn,
  enabled: Boolean(dsn),
  environment: process.env.NEXT_PUBLIC_APP_ENV?.trim() || process.env.NODE_ENV,
  dataCollection: sentryDataCollection,
  beforeSend(event) {
    return sanitizeSentryEvent(event) as typeof event;
  },
});
