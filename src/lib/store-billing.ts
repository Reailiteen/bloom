export type { StoreOffer, StorePlan } from './payments/types';

export const storeBillingAvailable = false;
function unavailable(): never { throw new Error('Store billing is unavailable.'); }
export async function storePlans(_profile: string) { return []; }
export async function storeOffer(_profile: string, _sku: string, _offer: string): Promise<import('./payments/types').StoreOffer | null> { return null; }
export async function purchaseStorePlan(_profile: string, _sku: string, _offer?: string, _winBack?: boolean) { unavailable(); }
export async function restoreStorePurchases(_profile: string) { unavailable(); }
export async function redeemAppleCode(_profile: string) { unavailable(); }
export async function identifyStoreBilling(_profile: string): Promise<void> {}
export async function clearStoreBilling(): Promise<void> {}
