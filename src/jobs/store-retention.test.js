import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { runCheckoutRecoveryJob, runReviewRequestJob, runLowStockJob } from './store-retention.js';

const query = (rows) => ({
  sort() { return this; },
  limit() { return this; },
  async lean() { return rows; },
});

describe('store retention jobs', () => {
  it('emails a consented abandoned checkout once per checkout', async () => {
    const updates = [];
    const leads = {
      find: () => query([{
        _id: 'lead-1',
        partnerId: 'partner-1',
        name: 'Ada',
        email: 'ada@example.com',
        lastCheckoutAt: new Date('2026-12-14T08:00:00Z'),
        checkoutCount: 2,
        paidOrders: 1,
        recoverySentFor: null,
      }]),
      updateOne: async (filter, update) => { updates.push({ filter, update }); },
    };
    const stores = {
      find: () => ({
        async lean() {
          return [{
            partnerId: 'partner-1',
            slug: 'ada',
            name: 'Ada Store',
            status: 'published',
            recoveryEnabled: true,
            recoveryDelayHours: 2,
          }];
        },
      }),
    };
    const sent = [];
    const result = await runCheckoutRecoveryJob({
      now: new Date('2026-12-14T11:00:00Z'),
      leads,
      stores,
      mail: async (to, subject) => { sent.push({ to, subject }); return { sent: true }; },
    });

    assert.equal(result.sent, 1);
    assert.equal(sent[0].to, 'ada@example.com');
    assert.match(sent[0].subject, /cart/);
    assert.equal(updates.length, 1);
    assert.equal(updates[0].update.$set.recoverySentFor.toISOString(), '2026-12-14T08:00:00.000Z');
  });

  it('asks for a review after delivery and skips orders already reviewed', async () => {
    const updates = [];
    const orders = {
      find: () => query([
        {
          _id: 'order-1',
          partnerId: 'partner-1',
          orderNumber: 'MS-1',
          reference: 'REF-1',
          deliveredAt: new Date('2026-12-10T10:00:00Z'),
          customer: { name: 'Ada', email: 'ada@example.com' },
          items: [{ name: 'Coffee' }],
        },
        {
          _id: 'order-2',
          partnerId: 'partner-1',
          orderNumber: 'MS-2',
          reference: 'REF-2',
          deliveredAt: new Date('2026-12-10T10:00:00Z'),
          customer: { name: 'Bola', email: 'bola@example.com' },
          items: [{ name: 'Tea' }],
        },
      ]),
      updateOne: async (filter, update) => { updates.push({ filter, update }); },
    };
    const stores = {
      find: () => ({
        async lean() {
          return [{
            partnerId: 'partner-1',
            slug: 'ada',
            name: 'Ada Store',
            reviewRequestEnabled: true,
            reviewRequestDelayDays: 3,
          }];
        },
      }),
    };
    const sent = [];
    const result = await runReviewRequestJob({
      now: new Date('2026-12-14T10:00:00Z'),
      orders,
      stores,
      reviews: { exists: async ({ orderId }) => orderId === 'order-2' },
      mail: async (to) => { sent.push(to); return { sent: true }; },
    });

    assert.equal(result.sent, 1);
    assert.deepEqual(sent, ['ada@example.com']);
    assert.equal(updates.length, 1);
  });

  it('notifies partners about low-stock variants and updates the alert stamp', async () => {
    const updates = [];
    const notified = [];
    const products = {
      find: () => query([{
        _id: 'listing-1',
        partnerId: 'partner-1',
        name: 'Cap',
        stock: 9,
        lowStockThreshold: 2,
        variants: [
          { value: 'Black', value2: 'Large', stock: 1 },
          { value: 'Black', value2: 'Medium', stock: 8 },
        ],
      }]),
      updateOne: async (filter, update) => { updates.push({ filter, update }); },
    };
    const stores = {
      find: () => ({
        async lean() {
          return [{ partnerId: 'partner-1', lowStockAlertsEnabled: true }];
        },
      }),
    };
    const result = await runLowStockJob({
      now: new Date('2026-12-14T08:10:00Z'),
      products,
      stores,
      notify: async (payload) => { notified.push(payload); return { status: 'notified' }; },
    });

    assert.equal(result.notified, 1);
    assert.equal(notified[0].lowItems[0].label, 'Black / Large');
    assert.equal(updates.length, 1);
  });
});
