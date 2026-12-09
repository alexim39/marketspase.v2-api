import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSupplierProductPricing } from './SupplierProductPricing.js';

test('supplier pricing turns a net partner price into a gross wholesale price', () => {
  const pricing = computeSupplierProductPricing({
    supplierNetPrice: 325000,
    retailPrice: 520000,
    commissionable: true,
    platformMarginRate: 0.15,
  });

  assert.equal(pricing.supplierNetPrice, 325000);
  assert.ok(pricing.grossWholesalePrice > 325000);
  assert.ok(pricing.platformMargin > 0);
  assert.ok(pricing.commission > 0);
  assert.ok(pricing.platformContribution > 0);
  assert.ok(pricing.resellerMargin > 0);
  assert.equal(pricing.canPublish, true);
});

test('supplier pricing blocks a retail price that leaves the reseller below the floor', () => {
  const pricing = computeSupplierProductPricing({
    supplierNetPrice: 325000,
    retailPrice: 360000,
    commissionable: true,
    platformMarginRate: 0.15,
  });

  assert.equal(pricing.canPublish, false);
  assert.ok(pricing.reasons.some((reason) => /margin/i.test(reason)));
});

test('supplier pricing reports incomplete when the supplier net price is missing', () => {
  const pricing = computeSupplierProductPricing({
    supplierNetPrice: 0,
    retailPrice: 480000,
  });

  assert.equal(pricing.status, 'incomplete');
  assert.equal(pricing.canPublish, false);
});
