export type StoreOffer = { id: string; price: string; duration: string };
export type StorePlan = { sku: string; price: string; intro?: StoreOffer; winBack?: StoreOffer };

export type MobileBillingProviderId = 'revenuecat';
export type WebBillingProviderId = 'dodo' | 'tap';

export interface MobileBillingAdapter {
  readonly id: MobileBillingProviderId | (string & {});
  readonly available: boolean;
  storePlans(profile: string): Promise<StorePlan[]>;
  storeOffer(profile: string, sku: string, offer: string): Promise<StoreOffer | null>;
  purchaseStorePlan(profile: string, sku: string, offer?: string, winBack?: boolean): Promise<void>;
  restoreStorePurchases(profile: string): Promise<void>;
  redeemAppleCode(profile: string): Promise<void>;
  identifyStoreBilling(profile: string): Promise<void>;
  clearStoreBilling(): Promise<void>;
}
