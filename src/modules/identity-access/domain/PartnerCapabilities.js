/**
 * Single source of truth for what an account may do.
 *
 * Commercial activity is open to every non-suspended, KYC-verified account:
 * members can sell, resell, own a store, fund campaigns, earn commissions,
 * receive bonuses and rank up. Activation is the cash-out gate: only an
 * activated partner can withdraw or send wallet transfers.
 *
 * Legacy rows predate `accountState` / `kycStatus`; missing values mean an
 * activated, verified partner so old accounts keep working. An explicit
 * `member` without a KYC stamp is treated as not started, not verified.
 */
export const partnerCapabilities = (partner = {}) => {
  if (!partner || typeof partner !== 'object') {
    return {
      accountState: 'member',
      kycStatus: 'not_started',
      activated: false,
      kycVerified: false,
      suspended: false,
      canActivate: false,
      canTrade: false,
      canFundCampaign: false,
      canOpenStore: false,
      canBuyResale: false,
      canSupplyProducts: false,
      canReceiveCommissions: false,
      canWithdraw: false,
      canTransferOut: false,
      canUsePartnerWorkspace: false,
    };
  }
  const suspended = Boolean(partner?.suspendedAt);
  const explicitMember = partner?.accountState === 'member';
  const accountState = explicitMember ? 'member' : 'partner';
  const kycStatus = partner?.kycStatus ?? (explicitMember ? 'not_started' : 'verified');
  const activated = accountState === 'partner';
  const kycVerified = kycStatus === 'verified';
  const canTrade = !suspended && kycVerified;
  const cashOutAllowed = activated && canTrade;

  return {
    accountState,
    kycStatus,
    activated,
    kycVerified,
    suspended,
    /** Member may buy the starter product only after identity is verified. */
    canActivate: accountState === 'member' && !suspended && kycVerified,
    /** Verified members can run every commercial feature before activation. */
    canTrade,
    canFundCampaign: canTrade,
    canOpenStore: canTrade,
    canBuyResale: canTrade,
    /** Supply partner products and have those products visible in catalogs. */
    canSupplyProducts: canTrade,
    canReceiveCommissions: canTrade,
    /** Activation is the only cash-out gate. */
    canWithdraw: cashOutAllowed,
    canTransferOut: cashOutAllowed,
    /** Messaging, community and learning are open to all non-suspended accounts. */
    canUsePartnerWorkspace: !suspended,
  };
};

export const hasCapability = (partner, capability) => (
  partnerCapabilities(partner)[capability] === true
);
