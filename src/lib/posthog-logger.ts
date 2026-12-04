import { posthog } from '../config/posthog';

type LogAttributes = Record<string, string | number | boolean | null>;

// This dedicated logger is the only route for log records added by the PostHog integration.
export function logPostHogInfo(message: string, attributes: LogAttributes) {
  posthog?.logger.info(message, attributes);
}

export function logPostHogWarn(message: string, attributes: LogAttributes) {
  posthog?.logger.warn(message, attributes);
}
