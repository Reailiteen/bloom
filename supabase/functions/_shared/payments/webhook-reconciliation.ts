import type { NormalizedSubscription, VerifiedWebWebhook } from './types.ts';

export async function reconcileWebhookSubscription(
  webhook: VerifiedWebWebhook,
  fetchCurrent: (subscriptionId: string) => Promise<NormalizedSubscription>,
): Promise<NormalizedSubscription | null> {
  const subscriptionId = webhook.subscriptionId?.trim() || webhook.subscription?.subscriptionRef.trim();
  if (subscriptionId) return await fetchCurrent(subscriptionId);
  return webhook.subscription ?? null;
}
