import test from 'node:test';
import assert from 'node:assert/strict';
import { runGrowthAllocationDueJob } from './growth-allocation-due.js';

test('runs partner allocation across active growth campaigns automatically', async () => {
  let input = null;
  let health = null;
  const result = await runGrowthAllocationDueJob({
    allocate: {
      execute: async (value) => {
        input = value;
        return {
          allocated: [{ partner: { id: 'p1' }, campaign: { id: 'c1' } }],
          skipped: { races: 0, failures: 0 },
          context: { campaigns: 1, candidates: 1, remainingCandidates: 0 },
        };
      },
    },
    pendingAutoActivate: false,
    runs: {
      updateOne: async (_filter, patch) => {
        health = patch;
        return { acknowledged: true };
      },
    },
  });

  assert.deepEqual(input, { campaignId: null, limit: 50 });
  assert.equal(result.allocated.length, 1);
  assert.ok(health);
  assert.equal(health.$set.lastOk, true);
});

test('returns a safe failure instead of throwing into the scheduler', async () => {
  const result = await runGrowthAllocationDueJob({
    allocate: { execute: async () => { throw new Error('boom'); } },
    pendingAutoActivate: false,
    runs: { updateOne: async () => ({ acknowledged: true }) },
  });

  assert.equal(result.skipped, false);
  assert.equal(result.error, 'boom');
});

test('auto-activates due pending campaigns before allocation', async () => {
  const calls = [];
  const result = await runGrowthAllocationDueJob({
    autoActivate: {
      execute: async (value) => {
        calls.push(['activate', value]);
        return { scanned: 1, activated: [{ id: 'c1', name: 'Legacy campaign' }], skipped: [] };
      },
    },
    allocate: {
      execute: async (value) => {
        calls.push(['allocate', value]);
        return { allocated: [], skipped: { races: 0, failures: 0 } };
      },
    },
    pendingAutoActivate: true,
    pendingAutoActivateHours: 6,
    runs: { updateOne: async () => ({ acknowledged: true }) },
  });

  assert.deepEqual(calls[0], ['activate', { hours: 6, limit: 50 }]);
  assert.deepEqual(calls[1], ['allocate', { campaignId: null, limit: 50 }]);
  assert.equal(result.autoActivation.activated.length, 1);
  assert.equal(result.autoActivation.activated[0].id, 'c1');
});

test('continues allocation when auto-activation fails', async () => {
  let allocated = false;
  const result = await runGrowthAllocationDueJob({
    autoActivate: {
      execute: async () => { throw new Error('activation down'); },
    },
    allocate: {
      execute: async () => {
        allocated = true;
        return { allocated: [], skipped: { races: 0, failures: 0 } };
      },
    },
    pendingAutoActivate: true,
    pendingAutoActivateHours: 6,
    runs: { updateOne: async () => ({ acknowledged: true }) },
  });

  assert.equal(allocated, true);
  assert.equal(result.autoActivation.error, 'activation down');
});
