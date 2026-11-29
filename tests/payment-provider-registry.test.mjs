import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getActiveMobileBillingProviderId,
  getActiveWebBillingProvider,
  getMobileBillingAdapter,
  isWebBillingProvider,
  registerMobileBillingAdapter,
  setActiveMobileBillingProvider,
} from '../src/lib/payments/registry.ts';

test('client payment registry defaults to dodo (web) and revenuecat (mobile)', () => {
  assert.equal(getActiveWebBillingProvider(), 'dodo');
  assert.equal(getActiveWebBillingProvider('tap'), 'tap');
  assert.equal(getActiveWebBillingProvider('dodo'), 'dodo');
  assert.equal(getActiveMobileBillingProviderId(), 'revenuecat');
});

test('client mobile adapter can be registered and swapped seamlessly at runtime', async () => {
  const customAdapter = {
    id: 'mock_mobile',
    available: true,
    async storePlans() {
      return [{ sku: 'bloom_basic_individual_month', price: '$7.99' }];
    },
    async storeOffer() {
      return null;
    },
    async purchaseStorePlan() {},
    async restoreStorePurchases() {},
    async redeemAppleCode() {},
    async identifyStoreBilling() {},
    async clearStoreBilling() {},
  };

  registerMobileBillingAdapter(customAdapter);
  setActiveMobileBillingProvider('mock_mobile');
  try {
    const active = getMobileBillingAdapter();
    assert.equal(active.id, 'mock_mobile');
    assert.equal(active.available, true);
    const plans = await active.storePlans('profile-1');
    assert.equal(plans.length, 1);
    assert.equal(plans[0].sku, 'bloom_basic_individual_month');
  } finally {
    setActiveMobileBillingProvider(undefined);
  }
});

test('isWebBillingProvider recognizes both dodo and legacy tap', () => {
  assert.equal(isWebBillingProvider('dodo'), true);
  assert.equal(isWebBillingProvider('tap'), true);
  assert.equal(isWebBillingProvider('app_store'), false);
  assert.equal(isWebBillingProvider('play_store'), false);
  assert.equal(isWebBillingProvider(null), false);
});
