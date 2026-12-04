// eslint-disable-next-line import/no-unresolved -- Supabase Edge resolves npm: specifiers.
import { PostHog } from 'npm:posthog-node';

const projectToken = Deno.env.get('POSTHOG_PROJECT_TOKEN')?.trim();
const host = Deno.env.get('POSTHOG_HOST')?.trim();
const isProduction = Deno.env.get('BLOOM_BILLING_ENVIRONMENT')?.trim() === 'production'
  || Boolean(Deno.env.get('DENO_DEPLOYMENT_ID'));

function warnMissingConfig(variable: 'POSTHOG_PROJECT_TOKEN' | 'POSTHOG_HOST') {
  if (!isProduction) {
    console.warn(
      `${variable} variable required by PostHog is missing or un-configured, this causes events to be silently missed. This error stops appearing once ${variable} is configured`,
    );
  }
}

if (!projectToken) warnMissingConfig('POSTHOG_PROJECT_TOKEN');
if (!host) warnMissingConfig('POSTHOG_HOST');

const posthog = projectToken && host
  ? new PostHog(projectToken, {
      host,
      privacyMode: false,
      enableExceptionAutocapture: false,
      captureAiRequestTimeoutMs: 3000,
      fetchRetryCount: 0,
    })
  : null;

type FireworksMessage = { role: string; content: string };
type FireworksResponse = {
  choices?: { finish_reason?: unknown; message?: { content?: unknown } }[];
  usage?: { prompt_tokens?: unknown; completion_tokens?: unknown };
};

function messagesFrom(payload: Record<string, unknown>): FireworksMessage[] {
  if (!Array.isArray(payload.messages)) return [];
  return payload.messages.flatMap((message) => {
    if (!message || typeof message !== 'object') return [];
    const value = message as Record<string, unknown>;
    return typeof value.role === 'string' && typeof value.content === 'string'
      ? [{ role: value.role, content: value.content }]
      : [];
  });
}

function finiteNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

export type FireworksGeneration = {
  distinctId: string;
  traceId: string;
  sessionId: string | null;
  spanName: string;
  model: string;
  request: Record<string, unknown>;
  response: FireworksResponse;
  latencyMs: number;
};

/**
 * Emits completed Fireworks requests to AI Observability with a bounded send attempt.
 */
export async function captureFireworksGeneration(generation: FireworksGeneration) {
  if (!posthog) return;

  const choice = generation.response.choices?.[0];
  const content = choice?.message?.content;
  if (typeof content !== 'string') return;

  const usage = generation.response.usage;
  const inputTokens = finiteNumber(usage?.prompt_tokens);
  const outputTokens = finiteNumber(usage?.completion_tokens);
  const temperature = finiteNumber(generation.request.temperature);
  const maxTokens = finiteNumber(generation.request.max_tokens);

  try {
    await posthog.captureAiImmediate({
      distinctId: generation.distinctId,
      event: '$ai_generation',
      properties: {
        $ai_trace_id: generation.traceId,
        $ai_session_id: generation.sessionId,
        $ai_span_name: generation.spanName,
        $ai_model: generation.model,
        $ai_provider: 'fireworks',
        $ai_input: messagesFrom(generation.request),
        ...(inputTokens === undefined ? {} : { $ai_input_tokens: inputTokens }),
        $ai_output_choices: [{ role: 'assistant', content }],
        ...(outputTokens === undefined ? {} : { $ai_output_tokens: outputTokens }),
        $ai_latency: generation.latencyMs / 1000,
        ...(typeof choice?.finish_reason === 'string' ? { $ai_stop_reason: choice.finish_reason } : {}),
        ...(temperature === undefined ? {} : { $ai_temperature: temperature }),
        ...(maxTokens === undefined ? {} : { $ai_max_tokens: maxTokens }),
      },
    });
  } catch {
    // Observability must never interfere with a successful LLM response.
  }
}
