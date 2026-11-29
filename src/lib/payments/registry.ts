import type { MobileBillingAdapter, WebBillingProviderId } from './types';

const unavailableAdapter: MobileBillingAdapter = {
  id: 'unavailable',
  available: false,
  async storePlans() { return []; },
  async storeOffer() { return null; },
  async purchaseStorePlan() { throw new Error('Store billing is unavailable.'); },
  async restoreStorePurchases() { throw new Error('Store billing is unavailable.'); },
  async redeemAppleCode() { throw new Error('Store billing is unavailable.'); },
  async identifyStoreBilling() {},
  async clearStoreBilling() {},
};

const mobileAdapters = new Map<string, MobileBillingAdapter>();
let activeMobileProviderId: string | undefined;

export function registerMobileBillingAdapter(adapter: MobileBillingAdapter): void {
  mobileAdapters.set(adapter.id, adapter);
}

export function setActiveMobileBillingProvider(id: string | undefined): void {
  activeMobileProviderId = id?.trim() || undefined;
}

export function getActiveMobileBillingProviderId(): string {
  return (
    activeMobileProviderId
    ?? process.env.EXPO_PUBLIC_MOBILE_BILLING_PROVIDER?.trim()
    ?? 'revenuecat'
  );
}

export function getMobileBillingAdapter(id?: string): MobileBillingAdapter {
  const target = id?.trim() || getActiveMobileBillingProviderId();
  return mobileAdapters.get(target) ?? unavailableAdapter;
}

export function getActiveWebBillingProvider(configured?: string | null): WebBillingProviderId {
  const raw = configured?.trim() || process.env.EXPO_PUBLIC_WEB_BILLING_PROVIDER?.trim() || 'dodo';
  return raw === 'tap' ? 'tap' : 'dodo';
}

export function isWebBillingProvider(provider: string | null | undefined): provider is WebBillingProviderId {
  return provider === 'dodo' || provider === 'tap';
}
