import { coachHandler, CoachProviderError, CoachRequestError } from '../_shared/coach.ts';
import { fireworksRequest } from '../_shared/fireworks-request.ts';
import { coachAccess } from '../_shared/coach-access.ts';
import { captureFireworksGeneration } from '../_shared/posthog-ai.ts';
import { admin, authenticateActiveProfile, userClient } from '../_shared/supabase.ts';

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
    const active = await authenticateActiveProfile(token);
    return active && access.permits(active.user.id) ? active.profileId : false;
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
  async generate({ context, prompt, kind, observability }) {
    const fireworksPayload = fireworksRequest(model, kind, context, prompt);
    const startedAt = performance.now();
    let response: Response;
    try {
      response = await fetch('https://api.fireworks.ai/inference/v1/chat/completions', {
        method: 'POST', headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify(fireworksPayload),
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
      await captureFireworksGeneration({ ...observability, model, request: fireworksPayload, response: data, latencyMs: performance.now() - startedAt });
    }
    try { return JSON.parse(choice.message.content); }
    catch { throw new CoachProviderError('response_json'); }
  },
}));
