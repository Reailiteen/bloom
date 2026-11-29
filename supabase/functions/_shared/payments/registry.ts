import { dodoWebProvider } from './dodo-adapter.ts';
import { revenueCatMobileProvider } from './revenuecat-adapter.ts';
import type {
  MobilePaymentProviderAdapter,
  MobilePaymentProviderId,
  WebPaymentProviderAdapter,
  WebPaymentProviderId,
} from './types.ts';

const webProviders = new Map<string, WebPaymentProviderAdapter>();
const mobileProviders = new Map<string, MobilePaymentProviderAdapter>();

export function registerWebProvider(adapter: WebPaymentProviderAdapter): void {
  webProviders.set(adapter.id, adapter);
}

export function registerMobileProvider(adapter: MobilePaymentProviderAdapter): void {
  mobileProviders.set(adapter.id, adapter);
}

export function getWebProvider(id: string): WebPaymentProviderAdapter {
  const adapter = webProviders.get(id);
  if (!adapter) {
    throw new Error(`Unsupported web payment provider: ${id}`);
  }
  return adapter;
}

export function getActiveWebProvider(configured?: string | null): WebPaymentProviderAdapter {
  const id = (configured?.trim() || Deno.env.get('BLOOM_WEB_PAYMENT_PROVIDER')?.trim() || 'dodo') as WebPaymentProviderId;
  return getWebProvider(id);
}

export function getMobileProvider(id: string): MobilePaymentProviderAdapter {
  const adapter = mobileProviders.get(id);
  if (!adapter) {
    throw new Error(`Unsupported mobile payment provider: ${id}`);
  }
  return adapter;
}

export function getActiveMobileProvider(configured?: string | null): MobilePaymentProviderAdapter {
  const id = (configured?.trim() || Deno.env.get('BLOOM_MOBILE_PAYMENT_PROVIDER')?.trim() || 'revenuecat') as MobilePaymentProviderId;
  return getMobileProvider(id);
}

registerWebProvider(dodoWebProvider);
registerMobileProvider(revenueCatMobileProvider);
