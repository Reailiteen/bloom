export type WebPaymentProviderId = 'dodo' | 'tap';
export type MobilePaymentProviderId = 'revenuecat';

export type NormalizedSubscriptionStatus = 'active' | 'grace_period' | 'expired' | 'revoked';

export type NormalizedSubscription = {
  provider: WebPaymentProviderId;
  profileId: string;
  householdId: string | null;
  subscriptionRef: string;
  customerRef: string;
  providerProductId: string;
  status: NormalizedSubscriptionStatus;
  startAt: string;
  periodStart: string;
  endAt: string;
  graceUntil: string | null;
  cancelAtEnd: boolean;
};

export type WebCheckoutRequest = {
  profileId: string;
  email?: string;
  productId: string;
  providerProductId: string;
  householdId: string | null;
  customerRef: string | null;
  returnUrl: string;
};

export type WebCheckoutResult = {
  sessionId: string;
  checkoutUrl: string | null;
  state: 'pending' | 'captured';
};

export type WebCheckoutStatus = {
  sessionId: string;
  state: 'pending' | 'captured' | 'declined';
  paymentId: string | null;
};

export type VerifiedWebWebhook = {
  eventId: string;
  eventType: string;
  reference: string;
  subscriptionId: string | null;
  subscription?: NormalizedSubscription | null;
};

export interface WebPaymentProviderAdapter {
  readonly id: WebPaymentProviderId;
  createCheckout(request: WebCheckoutRequest): Promise<WebCheckoutResult>;
  getCheckoutStatus(sessionId: string): Promise<WebCheckoutStatus>;
  fetchSubscription(subscriptionId: string, nowMs?: number): Promise<NormalizedSubscription>;
  cancelSubscription(subscriptionId: string): Promise<void>;
  resumeSubscription(subscriptionId: string): Promise<void>;
  createCustomerPortalUrl(customerId: string): Promise<string>;
  verifyWebhook(rawBody: string, headers: Headers, nowMs?: number): Promise<VerifiedWebWebhook>;
}

export interface MobilePaymentProviderAdapter {
  readonly id: MobilePaymentProviderId;
  syncCustomer(profileId: string, eventId?: string, eventType?: string): Promise<void>;
}
