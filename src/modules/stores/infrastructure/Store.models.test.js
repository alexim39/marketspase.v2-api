import test from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { StoreEscrowLedgerModel, StoreOrderModel } from './Store.models.js';

const objectId = () => new mongoose.Types.ObjectId();

const ledger = (type) => new StoreEscrowLedgerModel({
  orderId: objectId(),
  reference: 'MS-TEST-ESCROW',
  partnerId: objectId(),
  type,
  amountKobo: 100,
});

test('every escrow ledger type used by store settlement is accepted', () => {
  const types = [
    'customer_payment',
    'service_fee',
    'payment_fee',
    'partner_pending',
    'partner_release',
    'supplier_pending',
    'supplier_release',
    'platform_margin',
    'refund',
  ];
  for (const type of types) {
    const error = ledger(type).validateSync();
    assert.equal(error, undefined, `${type} should be a valid escrow ledger type`);
  }
});

test('unknown escrow ledger types remain rejected', () => {
  const error = ledger('unknown_escrow_type').validateSync();
  assert.ok(error?.errors?.type, 'unknown ledger types must fail validation');
});

test('store order fee and commission policies are constrained', () => {
  const order = (overrides = {}) => new StoreOrderModel({
    reference: 'MS-TEST-ORDER',
    orderNumber: 'MS-TEST-ORDER',
    storeId: objectId(),
    partnerId: objectId(),
    storeSlug: 'test-store',
    storeName: 'Test Store',
    customer: {
      name: 'Test Customer',
      email: 'customer@example.test',
      phone: '08000000000',
      street: '1 Test Street',
      city: 'Port Harcourt',
      state: 'Rivers',
      country: 'Nigeria',
    },
    amounts: {
      totalKobo: 10000,
      partnerPendingKobo: 8000,
      resellerMarginKobo: 8000,
      supplierAmountKobo: 1000,
      platformMarginKobo: 1000,
    },
    payment: { status: 'pending', reference: 'MS-TEST-ORDER' },
    ...overrides,
  });

  assert.equal(order().validateSync(), undefined);
  assert.equal(order({ commissionPolicy: 'none' }).validateSync(), undefined);
  assert.equal(order({ commissionPolicy: 'store-referral' }).validateSync(), undefined);
  assert.equal(order({ amounts: { totalKobo: 10000, paymentFeePolicy: 'platform' } }).validateSync(), undefined);
  assert.ok(order({ commissionPolicy: 'invalid' }).validateSync()?.errors?.commissionPolicy);
  assert.ok(order({ amounts: { totalKobo: 10000, paymentFeePolicy: 'invalid' } }).validateSync()?.errors?.['amounts.paymentFeePolicy']);
});

test('store order item can mark reserved supplier stock', () => {
  const order = new StoreOrderModel({
    reference: 'MS-TEST-STOCK',
    orderNumber: 'MS-TEST-STOCK',
    storeId: objectId(),
    partnerId: objectId(),
    storeSlug: 'test-store',
    storeName: 'Test Store',
    customer: {
      name: 'Test Customer',
      email: 'customer@example.test',
      phone: '08000000000',
      street: '1 Test Street',
      city: 'Port Harcourt',
      state: 'Rivers',
      country: 'Nigeria',
    },
    items: [{
      storeProductId: objectId(),
      productId: objectId(),
      supplierType: 'partner',
      supplierId: objectId(),
      name: 'Partner product',
      unitPriceKobo: 1000,
      quantity: 1,
      lineTotalKobo: 1000,
      productStockTracked: true,
    }],
    amounts: { totalKobo: 1000, partnerPendingKobo: 500, supplierAmountKobo: 400, platformMarginKobo: 100 },
    payment: { status: 'pending', reference: 'MS-TEST-STOCK' },
  });
  assert.equal(order.validateSync(), undefined);
  assert.equal(order.items[0].productStockTracked, true);
});
