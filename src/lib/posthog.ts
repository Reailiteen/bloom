import Constants from 'expo-constants';
import PostHog from 'posthog-react-native';

const rawProjectToken = Constants.expoConfig?.extra?.posthogProjectToken as string | undefined;
const projectToken = rawProjectToken?.trim() || undefined;
const rawHost = Constants.expoConfig?.extra?.posthogHost as string | undefined;
const host = rawHost?.trim() || undefined;
const appVersion = Constants.expoConfig?.version?.trim() || undefined;
const logEnvironment = typeof __DEV__ !== 'undefined' && __DEV__ ? 'development' : 'production';

function reportMissingConfiguration(variableName: 'POSTHOG_PROJECT_TOKEN' | 'POSTHOG_HOST') {
  if (__DEV__) {
    console.error(
      `${variableName} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variableName} is configured`,
    );
  }
}

if (!projectToken) reportMissingConfiguration('POSTHOG_PROJECT_TOKEN');
if (!host) reportMissingConfiguration('POSTHOG_HOST');

/** Shared PostHog client configured from Expo app-config extras. */
export const posthog: PostHog | null = projectToken && host
  ? new PostHog(projectToken, {
      host,
      captureAppLifecycleEvents: true,
      logs: {
        serviceName: 'bloom',
        serviceVersion: appVersion,
        environment: logEnvironment,
      },
      errorTracking: {
        autocapture: {
          uncaughtExceptions: true,
          unhandledRejections: true,
          // Rendering errors are captured by the root error boundary below; avoid duplicate console events.
          console: [],
        },
      },
    })
  : null;

/** Sends only explicit integration log lines through PostHog's native React Native log exporter. */
export const posthogLogger = {
  info(message: string, attributes?: Record<string, string | number | boolean>) {
    posthog?.logger.info(message, attributes);
  },
  error(message: string, attributes?: Record<string, string | number | boolean>) {
    posthog?.logger.error(message, attributes);
  },
};
