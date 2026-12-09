import test from 'node:test';
import assert from 'node:assert/strict';
import { runDepositReconcileJob } from './deposit-reconcile.js';

const NOW = new Date('2026-12-09T12:00:00.000Z');
const recent = new Date(NOW.getTime() - 2 * 60 * 60 * 1000);
const expired = new Date(NOW.getTime() - 25 * 60 * 60 * 1000);

const rowsQuery = (rows) => ({
  sort: () => ({
    limit: () => ({
      lean: async () => rows,
    }),
  }),
});

const pendingRow = (overrides = {}) => ({
  _id: 'd1',
  reference: 'DP1',
  partnerId: 'p1',
  method: 'paystack',
  status: 'pending',
  amountNgn: 2500,
  amountKobo: 250000,
  createdAt: recent,
  ...overrides,
});

const disabledOpay = { enabled: false };

test('deposit reconcile credits a provider-confirmed success once', async () => {
  const row = pendingRow();
  const seen = [];
  let creditCalls = 0;
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: {
      enabled: true,
      verify: async () => ({ status: 'success', amount: 250000, currency: 'NGN' }),
    },
    deposits: {
      find: () => rowsQuery([row]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    credit: async (args) => {
      creditCalls += 1;
      seen.push(args);
      return { status: 'success', deduped: false };
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 1, closed: 0, skipped: 0, failed: 0, review: 0 });
  assert.equal(creditCalls, 1);
  assert.equal(seen[0].intent.reference, 'DP1');
});

test('deposit reconcile closes an abandoned Paystack checkout only after 24 hours', async () => {
  let closed = null;
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: {
      enabled: true,
      verify: async () => ({ status: 'abandoned', amount: 250000, currency: 'NGN' }),
    },
    deposits: {
      find: () => rowsQuery([pendingRow({ createdAt: expired })]),
      updateOne: async (filter, update) => {
        closed = { filter, update };
        return { modifiedCount: 1 };
      },
    },
    credit: async () => {
      throw new Error('must not credit an abandoned checkout');
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 0, closed: 1, skipped: 0, failed: 0, review: 0 });
  assert.equal(closed.filter.status, 'pending');
  assert.equal(closed.update.$set.status, 'failed');
  assert.equal(closed.update.$set.lastCallback.data.status, 'abandoned');
});

test('deposit reconcile keeps a recently abandoned Paystack checkout open for late settlement', async () => {
  let closed = 0;
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: {
      enabled: true,
      verify: async () => ({ status: 'abandoned', amount: 250000, currency: 'NGN' }),
    },
    deposits: {
      find: () => rowsQuery([pendingRow({ createdAt: recent })]),
      updateOne: async () => {
        closed += 1;
        return { modifiedCount: 1 };
      },
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 0, closed: 0, skipped: 1, failed: 0, review: 0 });
  assert.equal(closed, 0);
});

test('deposit reconcile verifies and closes a created row the provider has no record of', async () => {
  let verified = 0;
  const notFound = new Error('Request failed with status code 404');
  notFound.response = { status: 404 };
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: {
      enabled: true,
      verify: async () => {
        verified += 1;
        throw notFound;
      },
    },
    deposits: {
      find: () => rowsQuery([pendingRow({ status: 'created' })]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 0, credited: 0, closed: 1, skipped: 0, failed: 0, review: 0 });
  assert.equal(verified, 1);
});

test('deposit reconcile credits a created row when Paystack confirms the charge', async () => {
  let creditCalls = 0;
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: {
      enabled: true,
      verify: async () => ({ status: 'success', amount: 250000, currency: 'NGN' }),
    },
    deposits: {
      find: () => rowsQuery([pendingRow({ status: 'created' })]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    credit: async () => {
      creditCalls += 1;
      return { status: 'success', deduped: false };
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 1, closed: 0, skipped: 0, failed: 0, review: 0 });
  assert.equal(creditCalls, 1);
});

test('deposit reconcile leaves a still-pending Paystack checkout for the next run', async () => {
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: {
      enabled: true,
      verify: async () => ({ status: 'pending', amount: 250000, currency: 'NGN' }),
    },
    deposits: {
      find: () => rowsQuery([pendingRow()]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 0, closed: 0, skipped: 1, failed: 0, review: 0 });
});

test('deposit reconcile closes a Paystack checkout the provider has no record of after the safety window', async () => {
  const notFound = new Error('Request failed with status code 404');
  notFound.response = { status: 404 };
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: { enabled: true, verify: async () => { throw notFound; } },
    deposits: {
      find: () => rowsQuery([pendingRow({ createdAt: expired })]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 0, credited: 0, closed: 1, skipped: 0, failed: 0, review: 0 });
});

test('deposit reconcile closes an Opay checkout the provider marked failed', async () => {
  const out = await runDepositReconcileJob({
    now: NOW,
    paystack: { enabled: false },
    opay: { enabled: true, queryStatus: async () => ({ status: 'CLOSE' }) },
    deposits: {
      find: () => rowsQuery([pendingRow({ method: 'opay', reference: 'OP1' })]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 0, closed: 1, skipped: 0, failed: 0, review: 0 });
});

test('deposit reconcile leaves an Opay success to the signed callback', async () => {
  const out = await runDepositReconcileJob({
    now: NOW,
    paystack: { enabled: false },
    opay: { enabled: true, queryStatus: async () => ({ status: 'SUCCESS' }) },
    deposits: {
      find: () => rowsQuery([pendingRow({ method: 'opay', reference: 'OP1' })]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    credit: async () => {
      throw new Error('Opay crediting belongs to the callback');
    },
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 0, closed: 0, skipped: 1, failed: 0, review: 0 });
});

test('deposit reconcile reports a success on an already-closed intent as review, never a credit', async () => {
  const out = await runDepositReconcileJob({
    now: NOW,
    opay: disabledOpay,
    paystack: {
      enabled: true,
      verify: async () => ({ status: 'success', amount: 250000, currency: 'NGN' }),
    },
    deposits: {
      find: () => rowsQuery([pendingRow()]),
      updateOne: async () => ({ modifiedCount: 1 }),
    },
    credit: async () => ({ status: 'review', reviewRequired: true }),
    notifier: async () => {},
  });

  assert.deepEqual(out, { checked: 1, credited: 0, closed: 0, skipped: 0, failed: 0, review: 1 });
});

test('deposit reconcile does nothing when both providers are disabled', async () => {
  const out = await runDepositReconcileJob({
    now: NOW,
    paystack: { enabled: false },
    opay: { enabled: false },
    deposits: { find: () => { throw new Error('must not query'); } },
  });

  assert.deepEqual(out, { checked: 0, credited: 0, closed: 0, skipped: 0, failed: 0, review: 0 });
});
