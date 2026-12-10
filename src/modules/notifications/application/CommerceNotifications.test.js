import test from 'node:test';
import assert from 'node:assert/strict';
import {
  notifyListingPaused,
  notifyListingStockDepleted,
  notifyProductArchived,
  notifyProductEscrowReleased,
  notifyProductRefundDuringHold,
  notifySupplierListingImpact,
  notifySupplierRestored,
  notifySupplierSuspended,
} from './CommerceNotifications.js';

const fakeStored = () => {
  const rows = [];
  return {
    rows,
    async create(data) {
      const row = { ...data, id: `n-${rows.length + 1}` };
      rows.push(row);
      return row;
    },
  };
};

test('listing paused and stock depleted notices point to the storefront', async () => {
  const stored = fakeStored();
  const paused = await notifyListingPaused({
    partnerId: 'p1',
    listingId: 'l1',
    productName: 'Custom Cap',
    reason: 'the supplier product changed',
    eventKey: 'l1:2',
  }, { stored });
  const stock = await notifyListingStockDepleted({
    partnerId: 'p1',
    listingId: 'l1',
    productName: 'Custom Cap',
    eventKey: 'l1:order-1',
  }, { stored });

  assert.equal(paused.status, 'notified');
  assert.equal(stock.status, 'notified');
  assert.equal(stored.rows[0].category, 'system');
  assert.equal(stored.rows[0].priority, 'high');
  assert.equal(stored.rows[0].link, '/dashboard/products/my-store');
  assert.equal(stored.rows[0].key, 'listing-paused:l1:2');
  assert.match(stored.rows[0].title, /Listing paused/);
  assert.equal(stored.rows[1].key, 'listing-stock-zero:l1:order-1');
  assert.match(stored.rows[1].title, /Out of stock/);
});

test('supplier suspension, restore and archive notices use supplier links', async () => {
  const stored = fakeStored();
  await notifySupplierSuspended({ supplierId: 's1', reason: 'KYC review', eventKey: 's1:2026' }, { stored });
  await notifySupplierRestored({ supplierId: 's1', eventKey: 's1:restore' }, { stored });
  await notifyProductArchived({
    supplierId: 's1', productId: 'pr1', productName: 'Cap', eventKey: 'pr1',
  }, { stored });

  assert.equal(stored.rows[0].link, '/dashboard/products/manage');
  assert.match(stored.rows[0].body, /KYC review/);
  assert.equal(stored.rows[1].key, 'supplier-restored:s1:restore');
  assert.equal(stored.rows[2].icon, 'archive');
  assert.match(stored.rows[2].body, /order history/);
});

test('supplier suspension warns resellers whose listings are hidden', async () => {
  const stored = fakeStored();
  const rows = [
    { partnerId: 'reseller-1', name: 'Cap A' },
    { partnerId: 'reseller-1', name: 'Cap B' },
    { partnerId: 'reseller-2', name: 'Cap C' },
    { partnerId: 'supplier-1', name: 'Own listing' },
  ];
  const storeProducts = {
    find: () => ({
      select: () => ({ lean: async () => rows }),
    }),
  };
  const result = await notifySupplierListingImpact({
    supplierId: 'supplier-1',
    supplierName: 'ZZ Supplier',
    eventKey: 'suspension-1',
  }, { stored, storeProducts });

  assert.equal(result.status, 'notified');
  assert.equal(result.notified, 2);
  assert.equal(stored.rows.length, 2);
  assert.equal(stored.rows[0].recipientId, 'reseller-1');
  assert.match(stored.rows[0].body, /2 published listings/);
  assert.equal(stored.rows[0].key, 'supplier-listing-hidden:reseller-1:suspension-1');
  assert.equal(stored.rows[0].link, '/dashboard/products/my-store');
});

test('product escrow notices distinguish supplier payout from buyer protection', async () => {
  const stored = fakeStored();
  await notifyProductEscrowReleased({
    recipientId: 's1',
    role: 'supplier',
    orderId: 'o1',
    orderNumber: 'PRD-1',
    amount: 5000,
    eventKey: 'o1',
  }, { stored });
  await notifyProductEscrowReleased({
    recipientId: 'buyer1',
    role: 'buyer',
    orderId: 'o1',
    orderNumber: 'PRD-1',
    amount: 5000,
    eventKey: 'o1',
  }, { stored });
  await notifyProductRefundDuringHold({
    supplierId: 's1',
    orderId: 'o2',
    orderNumber: 'PRD-2',
    amount: 5000,
    eventKey: 'o2',
  }, { stored });

  assert.equal(stored.rows[0].link, '/dashboard/products/manage');
  assert.match(stored.rows[0].body, /released to your wallet/);
  assert.equal(stored.rows[1].link, '/dashboard/products/order-history');
  assert.match(stored.rows[1].title, /Buyer protection ended/);
  assert.match(stored.rows[2].title, /escrow cancelled/);
  assert.match(stored.rows[2].body, /refunded/);
});

test('notification failures are reported, never thrown', async () => {
  const stored = { create: async () => { throw new Error('database down'); } };
  const result = await notifySupplierSuspended({ supplierId: 's1' }, { stored });
  assert.equal(result.status, 'failed');
  assert.match(result.error, /database down/);
});

test('missing recipient is skipped without writing', async () => {
  let writes = 0;
  const stored = { create: async () => { writes += 1; } };
  const result = await notifyListingPaused({ partnerId: '', productName: 'Cap' }, { stored });
  assert.equal(result.status, 'skipped');
  assert.equal(writes, 0);
});
