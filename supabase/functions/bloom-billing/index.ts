import { captureEdgeErrors, reportEdgeException } from '../_shared/sentry.ts';
import { admin, authenticateActiveUser, userClient } from '../_shared/supabase.ts';
import { json, record, requiredEnv, secureMatch, str, uuid } from '../_shared/billing.ts';
import {
  claimBillingWebhooks,
  finishBillingWebhook,
  queueBillingWebhook,
  type BillingWebhook,
} from '../_shared/billing-webhooks.ts';
import { getActiveMobileProvider, getActiveWebProvider, getWebProvider } from '../_shared/payments/registry.ts';
import { reconcileWebhookSubscription } from '../_shared/payments/webhook-reconciliation.ts';
import type { NormalizedSubscription } from '../_shared/payments/types.ts';

const customerActions = new Set([
  'checkout',
  'checkout_status',
  'sync_subscription_return',
  'portal',
  'cancel',
  'resume',
  'sync_subscription',
  'play_offer',
]);

async function applyNormalizedSubscription(
  sub: NormalizedSubscription,
  eventId?: string,
  eventType?: string,
) {
  const { data, error } = await admin.rpc('bloom_apply_web_subscription', {
    p_profile: sub.profileId,
    p_provider: sub.provider,
    p_subscription_ref: sub.subscriptionRef,
    p_customer_ref: sub.customerRef,
    p_provider_product_id: sub.providerProductId,
    p_status: sub.status,
    p_start_at: sub.startAt,
    p_period_start: sub.periodStart,
    p_end_at: sub.endAt,
    p_grace_until: sub.graceUntil,
    p_cancel_at_end: sub.cancelAtEnd,
    p_household_id: sub.householdId,
    p_event_id: eventId ?? null,
    p_event_type: eventType ?? null,
  });
  if (error) throw error;
  return data;
}

async function processWebhookItem(item: BillingWebhook) {
  if (item.provider === 'revenuecat') {
    const mobile = getActiveMobileProvider();
    await mobile.syncCustomer(item.webhook_reference, item.provider_event_id, item.event_type);
  } else {
    const web = getWebProvider(item.provider);
    if (item.webhook_reference.startsWith('sub_')) {
      const normalized = await web.fetchSubscription(item.webhook_reference);
      await applyNormalizedSubscription(normalized, item.provider_event_id, item.event_type);
    }
  }
  await finishBillingWebhook(item.id);
}

async function runWorker() {
  const webhooks = await claimBillingWebhooks();
  const results = await Promise.allSettled(webhooks.map(processWebhookItem));
  return {
    handled: results.length,
    failed: results.filter(result => result.status === 'rejected').length,
  };
}

Deno.serve(captureEdgeErrors('bloom-billing', async request => {
  const parts = new URL(request.url).pathname.split('/').filter(Boolean);
  const tail = parts[parts.length - 1] ?? '';
  const parent = parts[parts.length - 2] ?? '';
  const bearer = request.headers.get('authorization') ?? '';
  const origin = request.headers.get('origin');
  const allowedOrigin = Deno.env.get('BLOOM_BILLING_WEB_ORIGIN');
  const cors = origin && origin === allowedOrigin
    ? {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'POST, OPTIONS',
      vary: 'Origin',
      'access-control-allow-headers': 'authorization, apikey, x-client-info, content-type',
    }
    : undefined;
  const reply = (data: unknown, status = 200) => json(data, status, cors);

  if (request.method === 'OPTIONS') return new Response(null, { status: cors ? 204 : 403, headers: cors });
  if (request.method !== 'POST') return reply({ error: 'Method unavailable' }, 405);

  try {
    if (tail === 'worker') {
      if (!secureMatch(bearer, `Bearer ${requiredEnv('BLOOM_BILLING_WORKER_TOKEN')}`)) {
        return reply({ error: 'Unauthorized' }, 401);
      }
      const result = await runWorker();
      return reply(result, result.failed ? 503 : 200);
    }

    if (tail === 'webhook' || parent === 'webhook') {
      const providerId = parent === 'webhook' ? tail : undefined;
      const adapter = providerId ? getWebProvider(providerId) : getActiveWebProvider();
      const rawBody = await request.text();
      let verified;
      try {
        verified = await adapter.verifyWebhook(rawBody, request.headers);
      } catch {
        return reply({ error: 'Unauthorized' }, 401);
      }
      await queueBillingWebhook(adapter.id, verified.eventId, verified.eventType, verified.reference);
      // Webhooks may arrive out of order. Apply the provider's current snapshot,
      // not the possibly stale subscription body embedded in this event.
      const current = await reconcileWebhookSubscription(verified, (id) => adapter.fetchSubscription(id));
      if (current) await applyNormalizedSubscription(current, verified.eventId, verified.eventType);
      return reply({ received: true });
    }

    if (!bearer.startsWith('Bearer ')) return reply({ error: 'Unauthorized' }, 401);
    const token = bearer.slice(7);
    const active = await authenticateActiveUser(token);
    if (!active) return reply({ error: 'Unauthorized' }, 401);

    const client = userClient(token);
    const { data: profileData, error: profileError } = await client.rpc('bloom_current_profile');
    const profile = str(profileData?.profile_id);
    if (profileError || !uuid.test(profile) || profileData?.child_profile) {
      return reply({ error: 'Billing is managed by the payer' }, 403);
    }

    const body = record(await request.json());
    const action = str(body.action);
    if (!customerActions.has(action)) return reply({ error: 'Billing action unavailable' }, 400);
    const input = record(body.input);

    if (action === 'play_offer') {
      const { data, error } = await admin.rpc('bloom_billing_tap', {
        p_profile: profile,
        p_action: 'play_offer',
        p_input: input,
      });
      if (error) throw error;
      return reply(data);
    }

    const adapter = getActiveWebProvider();

    if (action === 'sync_subscription_return') {
      const subscriptionId = str(input.subscription_id).trim();
      if (!/^[A-Za-z0-9_-]{1,128}$/.test(subscriptionId)) return reply({ error: 'Subscription unavailable' }, 400);
      const returnProvider = input.provider === 'dodo' || input.provider === 'tap' ? str(input.provider) : adapter.id;
      const returnAdapter = getWebProvider(returnProvider);
      const fresh = await returnAdapter.fetchSubscription(subscriptionId);
      if (fresh.provider !== returnAdapter.id || fresh.profileId !== profile) return reply({ error: 'Subscription unavailable' }, 404);
      await applyNormalizedSubscription(fresh);
      return reply({ synced: true });
    }

    if (action === 'checkout') {
      const productId = str(input.product_id);
      if (!uuid.test(productId)) return reply({ error: 'Plan is unavailable' }, 400);
      const rawHousehold = str(input.household_id);
      const householdId = uuid.test(rawHousehold) ? rawHousehold : null;

      const { data: prepRaw, error: prepError } = await admin.rpc('bloom_prepare_web_checkout', {
        p_profile: profile,
        p_provider: adapter.id,
        p_product_id: productId,
        p_household_id: householdId,
      });
      if (prepError) throw prepError;
      const prep = record(prepRaw);
      const billingSite = requiredEnv('BLOOM_BILLING_WEB_ORIGIN').replace(/\/$/, '');
      const returnUrl = `${billingSite}/subscription?provider=${encodeURIComponent(adapter.id)}`;

      const session = await adapter.createCheckout({
        profileId: profile,
        email: active.user.email,
        productId,
        providerProductId: str(prep.provider_product_id),
        householdId: str(prep.household_id) || null,
        customerRef: str(prep.customer_ref) || null,
        returnUrl,
      });
      return reply({
        id: session.sessionId,
        state: session.state,
        checkout_url: session.checkoutUrl,
      });
    }

    if (action === 'checkout_status') {
      const sessionId = str(input.id).trim();
      if (!sessionId) return reply({ error: 'Checkout unavailable' }, 400);
      const status = await adapter.getCheckoutStatus(sessionId);
      return reply({ state: status.state, payment_id: status.paymentId });
    }

    const { data: ctxRaw, error: ctxError } = await admin.rpc('bloom_web_customer_context', {
      p_profile: profile,
      p_provider: adapter.id,
    });
    if (ctxError) throw ctxError;
    const ctx = record(ctxRaw);

    if (action === 'portal') {
      const customerRef = str(ctx.customer_ref).trim();
      if (!customerRef) return reply({ error: 'No web billing customer record found' }, 404);
      const portalUrl = await adapter.createCustomerPortalUrl(customerRef);
      return reply({ portal_url: portalUrl });
    }

    const providerSubId = str(ctx.provider_subscription_id).trim();
    if (!providerSubId) return reply({ error: 'Subscription unavailable' }, 404);

    if (action === 'cancel') {
      await adapter.cancelSubscription(providerSubId);
      const fresh = await adapter.fetchSubscription(providerSubId);
      await applyNormalizedSubscription(fresh);
      return reply({ ok: true });
    }

    if (action === 'resume') {
      await adapter.resumeSubscription(providerSubId);
      const fresh = await adapter.fetchSubscription(providerSubId);
      await applyNormalizedSubscription(fresh);
      return reply({ ok: true });
    }

    if (action === 'sync_subscription') {
      const fresh = await adapter.fetchSubscription(providerSubId);
      await applyNormalizedSubscription(fresh);
      return reply({ synced: true });
    }

    return reply({ error: 'Billing action unavailable' }, 400);
  } catch (error) {
    const value = record(error);
    const code = str(value.code);
    if (code === 'P0001' || code === '42501') {
      return reply({ error: str(value.message) }, 409);
    }
    await reportEdgeException('bloom-billing', error, { tail });
    return reply({ error: 'Billing is temporarily unavailable' }, 503);
  }
}));
