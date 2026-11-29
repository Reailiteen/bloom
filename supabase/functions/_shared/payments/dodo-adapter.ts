import { providerFetch, record, requiredEnv, secureMatch, str, uuid } from '../billing.ts';
import type {
  NormalizedSubscription,
  NormalizedSubscriptionStatus,
  VerifiedWebWebhook,
  WebCheckoutRequest,
  WebCheckoutResult,
  WebCheckoutStatus,
  WebPaymentProviderAdapter,
} from './types.ts';

const WEBHOOK_TOLERANCE_SECONDS = 300;
const GRACE_PERIOD_MS = 72 * 60 * 60 * 1000;

function dodoBaseUrl(): string {
  const mode = requiredEnv('BLOOM_BILLING_ENVIRONMENT');
  if (mode !== 'sandbox' && mode !== 'production') throw new Error('Invalid billing environment');
  return mode === 'sandbox' ? 'https://test.dodopayments.com' : 'https://live.dodopayments.com';
}

function dodoApiKey(): string {
  return requiredEnv('BLOOM_DODO_API_KEY');
}

function dodoWebhookSecret(): string {
  return requiredEnv('BLOOM_DODO_WEBHOOK_SECRET');
}

function isoOrNull(value: unknown): string | null {
  const raw = str(value).trim();
  if (!raw) return null;
  const ts = Date.parse(raw);
  return Number.isFinite(ts) ? new Date(ts).toISOString() : null;
}

function decodeStandardWebhookKey(secret: string): Uint8Array {
  const trimmed = secret.trim();
  const rawBase64 = trimmed.startsWith('whsec_') ? trimmed.slice(6) : trimmed;
  if (!rawBase64) throw new Error('Invalid webhook secret');
  const binary = atob(rawBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function verifyStandardWebhook(
  rawBody: string,
  headers: Headers,
  secret: string,
  nowMs: number = Date.now(),
): Promise<boolean> {
  const msgId = headers.get('webhook-id')?.trim() ?? '';
  const msgTimestamp = headers.get('webhook-timestamp')?.trim() ?? '';
  const msgSignatures = headers.get('webhook-signature')?.trim() ?? '';
  if (!msgId || !msgTimestamp || !msgSignatures) return false;

  const tsSeconds = Number(msgTimestamp);
  if (!Number.isFinite(tsSeconds)) return false;
  const nowSeconds = Math.floor(nowMs / 1000);
  if (Math.abs(nowSeconds - tsSeconds) > WEBHOOK_TOLERANCE_SECONDS) return false;

  const keyBytes = decodeStandardWebhookKey(secret);
  const signedContent = `${msgId}.${msgTimestamp}.${rawBody}`;
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sigBytes = new Uint8Array(
    await crypto.subtle.sign('HMAC', cryptoKey, new TextEncoder().encode(signedContent)),
  );
  let binary = '';
  for (const byte of sigBytes) binary += String.fromCharCode(byte);
  const expectedSig = btoa(binary);

  const candidates = msgSignatures.split(/\s+/).filter(Boolean);
  for (const entry of candidates) {
    const [version, signature] = entry.split(',', 2);
    if (version === 'v1' && signature && secureMatch(expectedSig, signature)) {
      return true;
    }
  }
  return false;
}

function safeHttpsUrl(value: unknown): string | null {
  try {
    const parsed = new URL(str(value));
    return parsed.protocol === 'https:' && !parsed.username && !parsed.password ? parsed.href : null;
  } catch {
    return null;
  }
}

export function normalizeDodoSubscription(
  payload: unknown,
  nowMs: number = Date.now(),
): NormalizedSubscription {
  const sub = record(payload);
  const metadata = record(sub.metadata);
  const customer = record(sub.customer);

  const subscriptionRef = str(sub.subscription_id).trim();
  const providerProductId = str(sub.product_id).trim();
  const profileId = str(metadata.bloom_profile_id).trim().toLowerCase();
  const rawHouseholdId = str(metadata.bloom_household_id).trim().toLowerCase();
  const householdId = uuid.test(rawHouseholdId) ? rawHouseholdId : null;
  const customerRef = str(customer.customer_id).trim();

  if (!subscriptionRef || !providerProductId || !uuid.test(profileId)) {
    throw new Error('Incomplete Dodo subscription payload');
  }

  const startAt = isoOrNull(sub.created_at) ?? new Date(nowMs).toISOString();
  const periodStart = isoOrNull(sub.previous_billing_date) ?? startAt;
  const endAt = isoOrNull(sub.next_billing_date) ?? new Date(nowMs + 30 * 24 * 60 * 60 * 1000).toISOString();
  const rawStatus = str(sub.status).toLowerCase();
  const endMs = Date.parse(endAt);

  let status: NormalizedSubscriptionStatus;
  let graceUntil: string | null = null;

  if (rawStatus === 'active') {
    status = 'active';
  } else if (rawStatus === 'on_hold' || rawStatus === 'past_due') {
    status = 'grace_period';
    graceUntil = new Date(Math.max(endMs, nowMs) + GRACE_PERIOD_MS).toISOString();
  } else if (rawStatus === 'cancelled' || rawStatus === 'canceled') {
    status = endMs > nowMs ? 'active' : 'expired';
  } else if (rawStatus === 'failed' || rawStatus === 'expired') {
    status = 'expired';
  } else {
    status = endMs > nowMs ? 'active' : 'expired';
  }

  const cancelAtEnd = Boolean(sub.cancel_at_next_billing_date)
    || rawStatus === 'cancelled'
    || rawStatus === 'canceled';

  return {
    provider: 'dodo',
    profileId,
    householdId,
    subscriptionRef,
    customerRef,
    providerProductId,
    status,
    startAt,
    periodStart,
    endAt,
    graceUntil,
    cancelAtEnd,
  };
}

async function dodoRequest(path: string, method: 'GET' | 'POST' | 'PATCH' = 'GET', body?: unknown) {
  const response = await providerFetch(`${dodoBaseUrl()}${path}`, dodoApiKey(), method, body);
  if (!response.ok) {
    throw new Error('Billing provider request failed');
  }
  return record(await response.json());
}

export const dodoWebProvider: WebPaymentProviderAdapter = {
  id: 'dodo',

  async createCheckout(request: WebCheckoutRequest): Promise<WebCheckoutResult> {
    const metadata: Record<string, string> = {
      bloom_profile_id: request.profileId,
      bloom_product_id: request.productId,
    };
    if (request.householdId) {
      metadata.bloom_household_id = request.householdId;
    }
    const payload = await dodoRequest('/checkouts', 'POST', {
      product_cart: [{ product_id: request.providerProductId, quantity: 1 }],
      return_url: request.returnUrl,
      metadata,
      ...(request.customerRef
        ? { customer: { customer_id: request.customerRef } }
        : request.email
          ? { customer: { email: request.email, name: 'Bloom Member' } }
          : {}),
    });
    const sessionId = str(payload.session_id).trim();
    if (!sessionId) throw new Error('Checkout session could not be created');
    const checkoutUrl = safeHttpsUrl(payload.checkout_url);
    return {
      sessionId,
      checkoutUrl,
      state: checkoutUrl ? 'pending' : 'captured',
    };
  },

  async getCheckoutStatus(sessionId: string): Promise<WebCheckoutStatus> {
    const payload = await dodoRequest(`/checkouts/${encodeURIComponent(sessionId)}`, 'GET');
    const paymentStatus = str(payload.payment_status).toLowerCase();
    const paymentId = str(payload.payment_id).trim() || null;
    const state = paymentStatus === 'succeeded'
      ? 'captured'
      : paymentStatus === 'failed' || paymentStatus === 'cancelled' || paymentStatus === 'canceled'
        ? 'declined'
        : 'pending';
    return { sessionId, state, paymentId };
  },

  async fetchSubscription(subscriptionId: string, nowMs?: number): Promise<NormalizedSubscription> {
    const payload = await dodoRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}`, 'GET');
    return normalizeDodoSubscription(payload, nowMs);
  },

  async cancelSubscription(subscriptionId: string): Promise<void> {
    await dodoRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}`, 'PATCH', {
      cancel_at_next_billing_date: true,
    });
  },

  async resumeSubscription(subscriptionId: string): Promise<void> {
    await dodoRequest(`/subscriptions/${encodeURIComponent(subscriptionId)}`, 'PATCH', {
      cancel_at_next_billing_date: false,
    });
  },

  async createCustomerPortalUrl(customerId: string): Promise<string> {
    const payload = await dodoRequest(
      `/customers/${encodeURIComponent(customerId)}/customer-portal/session`,
      'POST',
      {},
    );
    const link = safeHttpsUrl(payload.link);
    if (!link) throw new Error('Billing portal is unavailable');
    return link;
  },

  async verifyWebhook(rawBody: string, headers: Headers, nowMs?: number): Promise<VerifiedWebWebhook> {
    const ok = await verifyStandardWebhook(rawBody, headers, dodoWebhookSecret(), nowMs);
    if (!ok) throw new Error('Unauthorized webhook signature');
    const payload = record(JSON.parse(rawBody));
    const eventType = str(payload.type).trim();
    const data = record(payload.data);
    const subscriptionId = str(data.subscription_id).trim() || null;
    const paymentId = str(data.payment_id).trim() || null;
    const reference = subscriptionId ?? paymentId ?? '';
    const eventId = headers.get('webhook-id')?.trim() || str(payload.event_id).trim();
    if (!eventType || !eventId || !reference) {
      throw new Error('Invalid Dodo webhook payload');
    }
    let subscription: NormalizedSubscription | null = null;
    if (subscriptionId && uuid.test(str(record(data.metadata).bloom_profile_id))) {
      subscription = normalizeDodoSubscription(data, nowMs);
    }
    return { eventId, eventType, reference, subscriptionId, subscription };
  },
};
