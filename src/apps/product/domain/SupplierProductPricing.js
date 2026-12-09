import { pricingPolicy } from './ProductPricing.js';

const roundMoney = (value) => Math.round((Number(value) || 0) * 100) / 100;
const roundUpTo = (value, step = 100) => {
  const size = Math.max(Number(step) || 1, 1);
  return Math.ceil((Number(value) || 0) / size) * size;
};
const clamp = (value, min, max) => Math.min(Math.max(Number(value) || 0, min), max);
const nonNegative = (value) => Math.max(Number(value) || 0, 0);

/**
 * Platform margin rate applied to partner-supplied products. The partner
 * enters the net amount they must receive; the platform adds its margin,
 * payment fee and commission reserve on top to produce the gross wholesale
 * price. This keeps the existing commission engine funded from a real
 * platform margin rather than from a supplier payout.
 */
export const partnerPlatformMarginRate = () => {
  const raw = Number(process.env.PARTNER_PRODUCT_PLATFORM_MARGIN_PCT ?? 15);
  return clamp(Number.isFinite(raw) ? raw / 100 : 0.15, 0.05, 0.4);
};

/**
 * Price a partner-supplied product.
 *
 * `supplierNetPrice` is the partner's payout. `price`/`partnerPrice` become
 * the gross wholesale price the buyer pays. `cogs` in the commission engine
 * must be the supplier net price, which makes the platform margin identical
 * to an admin product's margin.
 */
export const computeSupplierProductPricing = ({
  supplierNetPrice,
  retailPrice,
  commissionable = true,
  platformMarginRate,
  handling = 0,
  policyOverrides = {},
} = {}) => {
  const policy = pricingPolicy(policyOverrides);
  const net = nonNegative(supplierNetPrice);
  const retail = nonNegative(retailPrice);
  const marginRate = clamp(
    platformMarginRate === undefined || platformMarginRate === null
      ? partnerPlatformMarginRate()
      : platformMarginRate,
    0.05,
    0.4,
  );
  const paymentRate = clamp(policy.paymentFeeRate, 0, 0.1);
  const denominator = 1 - marginRate - paymentRate;
  const gross = denominator > 0 ? roundUpTo(net / denominator, policy.roundTo) : 0;
  const paymentFee = roundMoney(gross * paymentRate);
  const platformMargin = roundMoney(gross - net - paymentFee);
  const commission = commissionable
    ? roundMoney(platformMargin * policy.commissionRate)
    : 0;
  const refundReserve = roundMoney(gross * policy.refundReserveRate);
  const rankReserve = commissionable
    ? roundMoney(platformMargin * policy.rankReserveRate)
    : 0;
  const platformContribution = roundMoney(
    platformMargin - commission - refundReserve - rankReserve - nonNegative(handling),
  );
  const platformContributionPct = gross > 0 ? platformContribution / gross : 0;
  const storeFee = roundMoney(retail * policy.storeServiceFeePct);
  const retailPaymentFee = roundMoney(retail * paymentRate);
  const resellerMargin = roundMoney(retail - gross - storeFee - retailPaymentFee);
  const resellerMarginPct = retail > 0 ? resellerMargin / retail : 0;

  const minimumRetailDenominator = 1
    - policy.storeServiceFeePct
    - policy.minPartnerMarginPct
    - paymentRate;
  const recommendedRetailDenominator = 1
    - policy.storeServiceFeePct
    - policy.targetPartnerMarginPct
    - paymentRate;
  const minimumRetailPrice = minimumRetailDenominator > 0
    ? roundUpTo(gross / minimumRetailDenominator, policy.roundTo)
    : 0;
  const recommendedRetailPrice = recommendedRetailDenominator > 0
    ? roundUpTo(gross / recommendedRetailDenominator, policy.roundTo)
    : 0;

  const reasons = [];
  const warnings = [];

  if (net <= 0) reasons.push('Enter the price you must receive for this product.');
  if (retail <= 0) reasons.push('Enter the price partners should sell this product for.');
  if (net > 0 && gross <= net) reasons.push('The platform price could not be calculated.');
  if (net > 0 && gross > net) {
    if (platformContribution <= 0) {
      reasons.push('This price leaves no platform margin after commission and fees.');
    } else if (
      platformContributionPct < policy.minPlatformContributionPct
      || platformContribution < policy.minPlatformContributionAmount
    ) {
      reasons.push(
        `Platform margin is below the minimum floor (${(policy.minPlatformContributionPct * 100).toFixed(0)}% and ₦${policy.minPlatformContributionAmount.toLocaleString()}).`,
      );
    }
    if (retail > 0) {
      if (resellerMargin <= 0) {
        reasons.push('Partners would make no profit at this selling price.');
      } else if (resellerMarginPct < policy.minPartnerMarginPct) {
        reasons.push(
          `Partner margin is below the minimum floor (${(policy.minPartnerMarginPct * 100).toFixed(0)}%).`,
        );
      } else if (resellerMarginPct < policy.targetPartnerMarginPct) {
        warnings.push(
          `Partner margin is below the ${(policy.targetPartnerMarginPct * 100).toFixed(0)}% target.`,
        );
      }
      if (minimumRetailPrice > retail) {
        reasons.push(
          `Raise the selling price to at least ₦${minimumRetailPrice.toLocaleString()} so partners keep the minimum margin.`,
        );
      }
    }
  }

  let status = 'healthy';
  if (reasons.length > 0) {
    status = net <= 0 || retail <= 0 ? 'incomplete' : 'blocked';
  } else if (warnings.length > 0) {
    status = 'thin';
  }

  return {
    mode: 'both',
    supplierNetPrice: roundMoney(net),
    retailPrice: roundMoney(retail),
    grossWholesalePrice: roundMoney(gross),
    platformMarginRate: Math.round(marginRate * 10000) / 10000,
    platformMargin: roundMoney(platformMargin),
    commissionable: commissionable === true,
    commission: roundMoney(commission),
    paymentFee: roundMoney(paymentFee),
    refundReserve: roundMoney(refundReserve),
    rankReserve: roundMoney(rankReserve),
    platformContribution: roundMoney(platformContribution),
    platformContributionPct: Math.round(platformContributionPct * 10000) / 10000,
    storeServiceFee: roundMoney(storeFee),
    retailPaymentFee: roundMoney(retailPaymentFee),
    resellerMargin: roundMoney(resellerMargin),
    resellerMarginPct: Math.round(resellerMarginPct * 10000) / 10000,
    minimumRetailPrice: roundMoney(minimumRetailPrice),
    recommendedRetailPrice: roundMoney(recommendedRetailPrice),
    status,
    canPublish: status === 'healthy' || status === 'thin',
    reasons,
    warnings,
  };
};
