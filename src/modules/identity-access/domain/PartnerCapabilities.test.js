import test from 'node:test';
import assert from 'node:assert/strict';
import { partnerCapabilities } from './PartnerCapabilities.js';

test('verified members can trade and earn before activation', () => {
  const caps = partnerCapabilities({ accountState: 'member', kycStatus: 'verified' });
  assert.equal(caps.activated, false);
  assert.equal(caps.canTrade, true);
  assert.equal(caps.canFundCampaign, true);
  assert.equal(caps.canOpenStore, true);
  assert.equal(caps.canBuyResale, true);
  assert.equal(caps.canSupplyProducts, true);
  assert.equal(caps.canReceiveCommissions, true);
  assert.equal(caps.canActivate, true);
  assert.equal(caps.canUsePartnerWorkspace, true);
});

test('members cannot withdraw or send wallet transfers until activation', () => {
  const caps = partnerCapabilities({ accountState: 'member', kycStatus: 'verified' });
  assert.equal(caps.canWithdraw, false);
  assert.equal(caps.canTransferOut, false);

  const partner = partnerCapabilities({ accountState: 'partner', kycStatus: 'verified' });
  assert.equal(partner.canWithdraw, true);
  assert.equal(partner.canTransferOut, true);
});

test('KYC is still required for commercial activity and cash-out', () => {
  const member = partnerCapabilities({ accountState: 'member', kycStatus: 'pending' });
  assert.equal(member.canTrade, false);
  assert.equal(member.canSupplyProducts, false);
  assert.equal(member.canOpenStore, false);
  assert.equal(member.canBuyResale, false);
  assert.equal(member.canFundCampaign, false);
  assert.equal(member.canReceiveCommissions, false);
  assert.equal(member.canWithdraw, false);

  const partner = partnerCapabilities({ accountState: 'partner', kycStatus: 'pending' });
  assert.equal(partner.canTrade, false);
  assert.equal(partner.canWithdraw, false);
  assert.equal(partner.canTransferOut, false);
});

test('suspension blocks every capability', () => {
  const caps = partnerCapabilities({
    accountState: 'partner',
    kycStatus: 'verified',
    suspendedAt: new Date(),
  });
  for (const key of [
    'canTrade', 'canFundCampaign', 'canOpenStore', 'canBuyResale',
    'canSupplyProducts', 'canReceiveCommissions', 'canWithdraw',
    'canTransferOut', 'canUsePartnerWorkspace',
  ]) {
    assert.equal(caps[key], false, `${key} must be blocked`);
  }
});

test('legacy partner rows without state fields remain activated and verified', () => {
  const caps = partnerCapabilities({});
  assert.equal(caps.accountState, 'partner');
  assert.equal(caps.kycStatus, 'verified');
  assert.equal(caps.canSupplyProducts, true);
  assert.equal(caps.canWithdraw, true);
});

test('an explicit member without a KYC stamp is not treated as verified', () => {
  const caps = partnerCapabilities({ accountState: 'member' });
  assert.equal(caps.kycStatus, 'not_started');
  assert.equal(caps.canTrade, false);
  assert.equal(caps.canSupplyProducts, false);
  assert.equal(caps.canActivate, false);
});
