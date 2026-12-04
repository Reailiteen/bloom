import { PostHog } from 'npm:posthog-node@6';

export type AiObservabilityContext = {
  distinctId: string;
  sessionId: string | null;
  traceId: string;
  spanName: string;
};

type FireworksUsage = { prompt_tokens?: unknown; completion_tokens?: unknown };

const token = Deno.env.get('POSTHOG_PROJECT_TOKEN')?.trim();
const host = Deno.env.get('POSTHOG_HOST')?.trim();
const isDeployed = Deno.env.get('ENVIRONMENT') === 'production' || Boolean(Deno.env.get('DENO_DEPLOYMENT_ID'));

if (!token && !isDeployed) {
  console.warn('POSTHOG_PROJECT_TOKEN variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_PROJECT_TOKEN is configured');
}
if (!host && !isDeployed) {
  console.warn('POSTHOG_HOST variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once POSTHOG_HOST is configured');
}

const posthog = token && host
  ? new PostHog(token, { host, privacyMode: false, enableExceptionAutocapture: false })
  : null;

export function captureFireworksGeneration(options: {
  observability: AiObservabilityContext;
  model: string;
  input: { role: string; content: string }[];
  output: string;
  maxTokens: number;
  temperature: number;
  latencySeconds: number;
  httpStatus: number;
  usage?: FireworksUsage;
}) {
  try {
    posthog?.captureAi({
      distinctId: options.observability.distinctId,
      event: '$ai_generation',
      properties: {
        $ai_trace_id: options.observability.traceId,
        $ai_session_id: options.observability.sessionId,
        $ai_span_name: options.observability.spanName,
        $ai_model: options.model,
        $ai_provider: 'fireworks',
        $ai_input: options.input,
        $ai_output_choices: [{ role: 'assistant', content: options.output }],
        $ai_max_tokens: options.maxTokens,
        $ai_temperature: options.temperature,
        $ai_latency: options.latencySeconds,
        $ai_http_status: options.httpStatus,
        ...(typeof options.usage?.prompt_tokens === 'number' ? { $ai_input_tokens: options.usage.prompt_tokens } : {}),
        ...(typeof options.usage?.completion_tokens === 'number' ? { $ai_output_tokens: options.usage.completion_tokens } : {}),
      },
    });
  } catch {
    // AI observability must not affect a successful model response.
  }
}
