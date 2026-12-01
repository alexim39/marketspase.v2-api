import test from 'node:test';
import assert from 'node:assert/strict';
import { TransactionModel } from './transaction.model.js';

const legacyRow = () => ({
  partnerId: '507f1f77bcf86cd799439011',
  amount: 12500,
  reference: 'MSA-TEST-001',
  status: 'Completed',
  paymentMethod: 'Wallet',
  transactionType: 'Debit',
});

test('ordinary wallet rows validate without a transfer direction', async () => {
  const doc = new TransactionModel(legacyRow());
  await doc.validate();
  assert.equal(doc.direction, undefined);
});

test('transfer rows accept an explicit direction', async () => {
  const doc = new TransactionModel({ ...legacyRow(), direction: 'out' });
  await doc.validate();
  assert.equal(doc.direction, 'out');
});

test('unknown direction values are still rejected', async () => {
  const doc = new TransactionModel({ ...legacyRow(), direction: 'sideways' });
  await assert.rejects(() => doc.validate(), /direction/);
});
