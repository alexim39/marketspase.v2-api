import test from 'node:test';
import assert from 'node:assert/strict';
import { ESCROW_LEDGER_TYPES, escrowReleaseAtFor } from './commerce-health.js';

test('the audit ledger enum matches every store escrow type', () => {
  const expected = [
    'customer_payment', 'service_fee', 'payment_fee', 'partner_pending', 'partner_release',
    'supplier_pending', 'supplier_release', 'platform_margin', 'refund',
  ];
  assert.deepEqual([...ESCROW_LEDGER_TYPES].sort(), expected.sort());
  assert.equal(new Set(ESCROW_LEDGER_TYPES).size, ESCROW_LEDGER_TYPES.length);
});

test('escrow release dates are clamped and anchored to the best available date', () => {
  const base = new Date('2026-12-01T12:00:00.000Z');
  const releaseAt = escrowReleaseAtFor({ escrow: { heldAt: base } }, 7, {
    dateFields: ['escrow.heldAt', 'fulfilledAt'],
  });
  assert.equal(releaseAt.toISOString(), '2026-12-08T12:00:00.000Z');
});

test('escrow release helper falls back to earlier date fields and clamps days', () => {
  const base = new Date('2026-11-01T00:00:00.000Z');
  const row = { fulfilledAt: base };
  assert.equal(
    escrowReleaseAtFor(row, 99, { dateFields: ['escrow.heldAt', 'fulfilledAt'] }).toISOString(),
    '2026-12-31T00:00:00.000Z',
  );
  assert.equal(
    escrowReleaseAtFor(row, -5, { dateFields: ['fulfilledAt'] }).toISOString(),
    base.toISOString(),
  );
});
