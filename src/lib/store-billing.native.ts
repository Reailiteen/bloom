import { getMobileBillingAdapter } from './payments/registry';
import './payments/revenuecat-mobile-adapter.native';
import type { StoreOffer, StorePlan } from './payments/types';

export type { StoreOffer, StorePlan };

export const storeBillingAvailable = getMobileBillingAdapter().available;

export function storePlans(profile: string): Promise<StorePlan[]> {
  return getMobileBillingAdapter().storePlans(profile);
}

export function storeOffer(profile: string, sku: string, offer: string): Promise<StoreOffer | null> {
  return getMobileBillingAdapter().storeOffer(profile, sku, offer);
}

export function purchaseStorePlan(profile: string, sku: string, offer?: string, winBack?: boolean): Promise<void> {
  return getMobileBillingAdapter().purchaseStorePlan(profile, sku, offer, winBack);
}

export function restoreStorePurchases(profile: string): Promise<void> {
  return getMobileBillingAdapter().restoreStorePurchases(profile);
}

export function redeemAppleCode(profile: string): Promise<void> {
  return getMobileBillingAdapter().redeemAppleCode(profile);
}

export function identifyStoreBilling(profile: string): Promise<void> {
  return getMobileBillingAdapter().identifyStoreBilling(profile);
}

export function clearStoreBilling(): Promise<void> {
  return getMobileBillingAdapter().clearStoreBilling();
}
