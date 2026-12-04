import { captureFireworksGeneration, type AiObservabilityContext } from '../_shared/ai-observability.ts';
import { coachHandler, CoachProviderError, CoachRequestError } from '../_shared/coach.ts';
import { fireworksRequest } from '../_shared/fireworks-request.ts';
import { coachAccess } from '../_shared/coach-access.ts';
import { admin, authenticateActiveUser, userClient } from '../_shared/supabase.ts';

const model = Deno.env.get('FIREWORKS_MODEL') ?? '';
const apiKey = Deno.env.get('FIREWORKS_API_KEY') ?? '';
const testMode = Deno.env.get('BLOOM_COACH_TEST_MODE') === 'true';
const access = coachAccess({ enabled: Deno.env.get('BLOOM_COACH_ENABLED') === 'true',
  providerApproved: Deno.env.get('FIREWORKS_DATA_SHARING_APPROVED') === 'true',
  modelVerified: Deno.env.get('FIREWORKS_MODEL_VERIFIED') === 'true', model, apiKeyPresent: Boolean(apiKey),
  testMode, testUserId: Deno.env.get('BLOOM_COACH_TEST_USER_ID') ?? '',
  testExpiresAt: Deno.env.get('BLOOM_COACH_TEST_EXPIRES_AT') ?? '' });
const minorsApproved = !testMode && Deno.env.get('BLOOM_MINOR_COACH_APPROVED') === 'true';

async function limitedJson(response: Response): Promise<unknown> {
  if (!response.body) throw new Error('Provider response unavailable');
  const reader = response.body.getReader(); const chunks: Uint8Array[] = []; let size = 0;
  while (true) {
    const item = await reader.read(); if (item.done) break;
    size += item.value.length;
    if (size > 65536) { await reader.cancel(); throw new Error('Provider response too large'); }
    chunks.push(item.value);
  }
  const bytes = new Uint8Array(size); let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.length; }
  return JSON.parse(new TextDecoder().decode(bytes));
}

Deno.serve(coachHandler({
  enabled: access.enabled, minorsApproved, testDiagnostics: testMode,
  async authenticate(token) {
    const active = await authenticateActiveUser(token);
    return active && access.permits(active.user.id) ? active.user.id : null;
  },
  async begin(token, id, kind, prompt) {
    const { data, error } = await userClient(token).rpc('bloom_begin_coach_request', { p_request_id: id, p_kind: kind, p_prompt: prompt });
    if (error) {
      if (error.message === 'Coaching consent and eligibility are required') throw new CoachRequestError('consent_required');
      if (error.message === 'Coaching request limit reached') throw new CoachRequestError('request_limit');
      if (error.message === 'A coaching request is already running') throw new CoachRequestError('request_in_progress');
      throw new Error('Coaching request unavailable');
    }
    if (!data || typeof data.status !== 'string') throw new Error('Coaching request unavailable');
    if (data.status === 'pending' && data.context && typeof data.context === 'object'
      && !((data.context as Record<string, unknown>).is_child === true && !minorsApproved)) {
      const { data: sharedMemory, error: memoryError } = await userClient(token).rpc('bloom_growth_ai_memory_context', { p_module_id: 'exercise' });
      if (memoryError || !Array.isArray(sharedMemory)) {
        await admin.rpc('bloom_fail_coach_request', { p_request_id: id });
        throw new Error('Could not prepare opted-in memory');
      }
      data.context = { ...(data.context as Record<string, unknown>), shared_memory: sharedMemory };
    }
    return data;
  },
  async finish(id, message, proposal) {
    const { error } = await admin.rpc('bloom_finish_coach_request', { p_request_id: id, p_reply: message, p_proposal: proposal });
    if (error) throw new Error('Could not save coaching response');
  },
  async fail(id) { await admin.rpc('bloom_fail_coach_request', { p_request_id: id }); },
  async generate({ context, prompt, kind, observability }: { context: Record<string, unknown>; prompt: string; kind: string; observability?: AiObservabilityContext }) {
    const completion = fireworksRequest(model, kind, context, prompt);
    const startedAt = Date.now();
    let response: Response;
    try {
      response = await fetch('https://api.fireworks.ai/inference/v1/chat/completions', {
        method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify(completion),
      });
    } catch (error) {
      throw new CoachProviderError(error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name) ? 'timeout' : 'network');
    }
    if (!response.ok) throw new CoachProviderError('http', response.status);
    let data: { choices?: { finish_reason?: string; message?: { content?: unknown } }[]; usage?: { prompt_tokens?: unknown; completion_tokens?: unknown } };
    try { data = await limitedJson(response) as typeof data; }
    catch { throw new CoachProviderError('response_body'); }
    const choice = data.choices?.[0];
    if (choice?.finish_reason === 'length') throw new CoachProviderError('truncated');
    if (!choice || typeof choice.message?.content !== 'string' || choice.message.content.length > 20000) throw new CoachProviderError('invalid_content');
    if (observability) {
      captureFireworksGeneration({
        observability,
        model,
        input: completion.messages,
        output: choice.message.content,
        maxTokens: completion.max_tokens,
        temperature: completion.temperature,
        latencySeconds: (Date.now() - startedAt) / 1000,
        httpStatus: response.status,
        usage: data.usage,
      });
    }
    try { return JSON.parse(choice.message.content); }
    catch { throw new CoachProviderError('response_json'); }
  },
}));
