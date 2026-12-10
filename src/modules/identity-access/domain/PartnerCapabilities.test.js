import test from 'node:test';
import assert from 'node:assert/strict';
import { partnerCapabilities } from './PartnerCapabilities.js';

test('canSupplyProducts requires an active, verified, non-suspended partner', () => {
  assert.equal(partnerCapabilities({ accountState: 'partner', kycStatus: 'verified' }).canSupplyProducts, true);
  assert.equal(partnerCapabilities({ accountState: 'member', kycStatus: 'verified' }).canSupplyProducts, false);
  assert.equal(partnerCapabilities({ accountState: 'partner', kycStatus: 'pending' }).canSupplyProducts, false);
  assert.equal(
    partnerCapabilities({ accountState: 'partner', kycStatus: 'verified', suspendedAt: new Date() }).canSupplyProducts,
    false,
  );
});

test('legacy partner rows without state fields remain supply-capable', () => {
  assert.equal(partnerCapabilities({}).canSupplyProducts, true);
});
