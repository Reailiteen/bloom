import type { MobilePaymentProviderAdapter } from './types.ts';

export const revenueCatMobileProvider: MobilePaymentProviderAdapter = {
  id: 'revenuecat',
  async syncCustomer(profileId: string, eventId?: string, eventType?: string): Promise<void> {
    const { syncRevenueCat } = await import('../revenuecat-sync.ts');
    await syncRevenueCat(profileId, eventId, eventType);
  },
};
