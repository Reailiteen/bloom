import { revenueCatProfiles, revenueCatSubscriptions } from './revenuecat-billing.ts';
import { tapMinor, tapResult, verifyTapWebhook } from './tap-billing.ts';
import { normalizeDodoSubscription, verifyStandardWebhook } from './payments/dodo-adapter.ts';
import { getActiveMobileProvider, getActiveWebProvider, getWebProvider, registerWebProvider } from './payments/registry.ts';
import { reconcileWebhookSubscription } from './payments/webhook-reconciliation.ts';
import type { WebPaymentProviderAdapter } from './payments/types.ts';

const profile = '00000000-0000-4000-8000-000000000001';
const other = '00000000-0000-4000-8000-000000000002';
const household = '00000000-0000-4000-8000-000000000009';
const now = Date.parse('2026-06-01T12:00:00Z');

function assert(condition: unknown, detail: string): asserts condition {
  if (!condition) throw new Error(detail);
}

Deno.test('RevenueCat canonical customer ownership, environments, Play base-plan mapping and revocation', () => {
  const entry = {
    original_purchase_date: '2026-05-25T12:00:00Z', expires_date: '2026-06-22T12:00:00Z',
    is_sandbox: true, store: 'play_store', product_plan_identifier: 'month',
  };
  const payload = { subscriber: { original_app_user_id: profile, subscriptions: {
    'bloom-basic': entry,
    'bloom-premium': { ...entry, store: 'app_store', is_sandbox: false },
    'shared': { ...entry, store: 'app_store', ownership_type: 'FAMILY_SHARED' },
  } } };
  const result = revenueCatSubscriptions(payload, profile, true, now);
  assert(result.length === 1 && result[0].sku === 'bloom-basic:month', 'wrong store or plan');
  assert(result[0].status === 'active', 'active subscription lost');
  const only = (subscription: unknown) => ({ subscriber: { original_app_user_id: profile, subscriptions: { basic: subscription } } });
  const grace = revenueCatSubscriptions(only({
    ...entry, expires_date: '2026-06-01T11:00:00Z', grace_period_expires_date: '2026-06-04T12:00:00Z',
  }), profile, true, now);
  assert(grace[0].status === 'grace_period', 'provider grace not recognized');
  const refund = '2026-06-01T10:00:00Z';
  const current = revenueCatSubscriptions(only({ ...entry, refunded_at: refund }), profile, true, now)[0];
  assert(current.status === 'active' && current.refunded_at === new Date(refund).toISOString(),
    'a refund record should retain independently verified active coverage');
  const revoked = revenueCatSubscriptions(only({
    ...entry, expires_date: refund, refunded_at: refund,
  }), profile, true, now)[0];
  assert(revoked.status === 'revoked' && revoked.refunded_at === current.refunded_at,
    'a shortened paid period should revoke coverage while preserving the refund');
  const renewed = revenueCatSubscriptions(only({
    ...entry, purchase_date: '2026-06-01T11:00:00Z', refunded_at: refund,
  }), profile, true, now)[0];
  assert(renewed.status === 'active', 'a historical refund stopped a verified renewal');
  try { revenueCatSubscriptions(payload, other, true, now); }
  catch { return; }
  throw new Error('RevenueCat alias acquired another profile’s subscription');
});

Deno.test('RevenueCat reconciles both sides of a transfer and ignores anonymous aliases', () => {
  const profiles = revenueCatProfiles({ type: 'TRANSFER', transferred_from: [profile, '$RCAnonymousID:fixture'],
    transferred_to: [other, other] });
  assert(profiles.join(',') === [profile, other].join(','), 'transfer lookup incomplete');
});

Deno.test('Tap preserves minor units across currencies and refuses ambiguous amounts', () => {
  assert(tapMinor(14.399, 'KWD') === 14399, 'incorrect three-digit rounding');
  assert(tapMinor(14, 'JPY') === 14, 'incorrect zero-digit rounding');
  try { tapMinor('14.399', 'USD'); } catch { return; }
  throw new Error('fractional minor unit was accepted');
});

Deno.test('Tap webhook verifies a deterministic hash and rejects status changes', async () => {
  const charge = {
    id: 'chg_fixture', object: 'charge', amount: 17.61, currency: 'USD', status: 'CAPTURED',
    live_mode: false, transaction: { created: 1770000000000 },
    reference: { gateway: 'fixture-gateway', payment: 'fixture-payment', order: profile },
  };
  const encoder = new TextEncoder();
  const secret = 'test-key-only';
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(
    'x_idchg_fixturex_amount17.61x_currencyUSDx_gateway_referencefixture-gatewayx_payment_referencefixture-paymentx_statusCAPTUREDx_created1770000000000',
  )));
  const signature = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  assert(await verifyTapWebhook(charge, signature, secret), 'valid Tap webhook was rejected');
  assert(!await verifyTapWebhook({ ...charge, status: 'DECLINED' }, signature, secret), 'tampered webhook was accepted');
  assert(tapResult(charge, false).values.state === 'captured', 'charge state mismatch');
  assert(tapResult({ ...charge, object: 'refund', status: 'ACCEPTED', charge_id: charge.id }, false).values.state === 'pending',
    'gateway acceptance marked refund as settled');
  try { tapResult(charge, true); } catch { return; }
  throw new Error('sandbox charge was accepted in production');
});

Deno.test('Dodo Standard Webhooks verifies valid v1 signatures and rejects tampered or stale requests', async () => {
  const rawKeyBytes = new TextEncoder().encode('super-secret-dodo-webhook-key-32b');
  let keyBin = '';
  for (const b of rawKeyBytes) keyBin += String.fromCharCode(b);
  const secret = `whsec_${btoa(keyBin)}`;
  const msgId = 'msg_test_123';
  const ts = String(Math.floor(now / 1000));
  const rawBody = JSON.stringify({
    type: 'subscription.active',
    data: {
      subscription_id: 'sub_abc123',
      product_id: 'pdt_123',
      status: 'active',
      customer: { customer_id: 'cust_999' },
      metadata: { bloom_profile_id: profile },
    },
  });

  const cryptoKey = await crypto.subtle.importKey('raw', rawKeyBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sigBytes = new Uint8Array(
    await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(`${msgId}.${ts}.${rawBody}`)),
  );
  let sigBin = '';
  for (const b of sigBytes) sigBin += String.fromCharCode(b);
  const validSig = `v1,${btoa(sigBin)}`;

  const headers = new Headers({
    'webhook-id': msgId,
    'webhook-timestamp': ts,
    'webhook-signature': `v1,invalidSig== ${validSig}`,
  });

  assert(await verifyStandardWebhook(rawBody, headers, secret, now), 'valid Dodo webhook rejected');
  assert(!await verifyStandardWebhook(`${rawBody} `, headers, secret, now), 'tampered Dodo body accepted');
  assert(!await verifyStandardWebhook(rawBody, headers, secret, now + 400_000), 'stale Dodo timestamp accepted');
});

Deno.test('Dodo subscription normalization maps active, grace_period, cancelled, and expired cleanly', () => {
  const active = normalizeDodoSubscription({
    subscription_id: 'sub_1',
    product_id: 'pdt_basic_month',
    status: 'active',
    customer: { customer_id: 'cust_1' },
    created_at: '2026-05-01T12:00:00Z',
    previous_billing_date: '2026-05-01T12:00:00Z',
    next_billing_date: '2026-06-01T12:00:00Z',
    cancel_at_next_billing_date: false,
    metadata: { bloom_profile_id: profile, bloom_household_id: household },
  }, now);
  assert(active.provider === 'dodo' && active.status === 'active' && active.householdId === household, 'active mapping failed');

  const onHold = normalizeDodoSubscription({
    subscription_id: 'sub_2',
    product_id: 'pdt_basic_month',
    status: 'on_hold',
    customer: { customer_id: 'cust_1' },
    next_billing_date: '2026-06-01T10:00:00Z',
    metadata: { bloom_profile_id: profile },
  }, now);
  assert(onHold.status === 'grace_period' && onHold.graceUntil !== null, 'on_hold should map to grace_period');

  const cancelledFuture = normalizeDodoSubscription({
    subscription_id: 'sub_3',
    product_id: 'pdt_basic_month',
    status: 'cancelled',
    customer: { customer_id: 'cust_1' },
    next_billing_date: '2026-06-15T12:00:00Z',
    metadata: { bloom_profile_id: profile },
  }, now);
  assert(cancelledFuture.status === 'active' && cancelledFuture.cancelAtEnd === true, 'cancelled with remaining term should stay active with cancelAtEnd');

  const expired = normalizeDodoSubscription({
    subscription_id: 'sub_4',
    product_id: 'pdt_basic_month',
    status: 'expired',
    customer: { customer_id: 'cust_1' },
    next_billing_date: '2026-05-15T12:00:00Z',
    metadata: { bloom_profile_id: profile },
  }, now);
  assert(expired.status === 'expired', 'expired subscription should be expired');
});

Deno.test('out-of-order subscription webhook applies the provider current snapshot', async () => {
  const staleEvent = normalizeDodoSubscription({
    subscription_id: 'sub_ordered', product_id: 'pdt_basic_month', status: 'expired',
    customer: { customer_id: 'cust_1' }, next_billing_date: '2026-05-15T12:00:00Z',
    metadata: { bloom_profile_id: profile },
  }, now);
  const currentProviderSnapshot = normalizeDodoSubscription({
    subscription_id: 'sub_ordered', product_id: 'pdt_basic_month', status: 'active',
    customer: { customer_id: 'cust_1' }, previous_billing_date: '2026-05-01T12:00:00Z',
    next_billing_date: '2026-06-15T12:00:00Z', metadata: { bloom_profile_id: profile },
  }, now);
  let fetchedId = '';
  const result = await reconcileWebhookSubscription({
    eventId: 'older-event', eventType: 'subscription.expired', reference: 'sub_ordered',
    subscriptionId: 'sub_ordered', subscription: staleEvent,
  }, async (subscriptionId) => {
    fetchedId = subscriptionId;
    return currentProviderSnapshot;
  });
  assert(fetchedId === 'sub_ordered', 'provider was not queried for the subscription reference');
  assert(result?.status === 'active' && result.endAt === currentProviderSnapshot.endAt,
    'stale webhook body overrode the provider current snapshot');
});

Deno.test('Payment provider registry resolves default Dodo + RevenueCat and supports swapping providers', () => {
  assert(getActiveWebProvider().id === 'dodo', 'default web provider should be dodo');
  assert(getActiveMobileProvider().id === 'revenuecat', 'default mobile provider should be revenuecat');

  const stubTap: WebPaymentProviderAdapter = {
    ...getWebProvider('dodo'),
    id: 'tap',
  };
  registerWebProvider(stubTap);
  assert(getActiveWebProvider('tap').id === 'tap', 'registered provider override failed');

  let threw = false;
  try {
    getWebProvider('unknown_gateway');
  } catch {
    threw = true;
  }
  assert(threw, 'unknown provider should throw');
});
