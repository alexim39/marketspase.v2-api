import assert from 'node:assert/strict';
import test from 'node:test';
import { runProductEscrowReleaseJob } from './product-orders.js';

test('product escrow job reports released rows', async () => {
  const result = await runProductEscrowReleaseJob({
    release: async () => ({ checked: 3, released: 2, failed: 0, commissionsReleased: 2 }),
  });
  assert.deepEqual(result, { checked: 3, released: 2, failed: 0, commissionsReleased: 2 });
});

test('product escrow job never throws into the scheduler', async () => {
  const result = await runProductEscrowReleaseJob({
    release: async () => { throw new Error('database down'); },
  });
  assert.equal(result.failed, 1);
  assert.equal(result.released, 0);
});
