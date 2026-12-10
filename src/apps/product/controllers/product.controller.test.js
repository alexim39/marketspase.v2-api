import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  pausePublishedListings,
  previewProductPricing,
  productEscrowHoldDays,
  productVisibleForSupplier,
  resetPartnerApprovalForMedia,
} from './product.controller.js';

const response = () => ({
  statusCode: 0,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

describe('supplier visibility and partner media approval', () => {
  it('hides partner products whose supplier is no longer active', () => {
    const active = new Set(['supplier-1']);
    assert.equal(productVisibleForSupplier({ supplierType: 'platform' }, active), true);
    assert.equal(productVisibleForSupplier({ supplierType: 'partner', supplierId: 'supplier-1' }, active), true);
    assert.equal(productVisibleForSupplier({ supplierType: 'partner', supplierId: 'supplier-2' }, active), false);
    assert.equal(productVisibleForSupplier({ supplierType: 'partner' }, active), false);
  });

  it('resets a partner product to draft when media changes', () => {
    const product = {
      supplierType: 'partner',
      approvalStatus: 'approved',
      status: 'active',
      submittedAt: new Date(),
      reviewedAt: new Date(),
      reviewedBy: 'admin',
      rejectionReason: '',
    };
    assert.equal(resetPartnerApprovalForMedia(product), true);
    assert.equal(product.approvalStatus, 'draft');
    assert.equal(product.status, 'draft');
    assert.equal(product.submittedAt, null);
    assert.equal(product.reviewedAt, null);
    assert.equal(product.reviewedBy, null);
  });

  it('does not reset platform products', () => {
    const product = { supplierType: 'platform', approvalStatus: 'approved', status: 'active' };
    assert.equal(resetPartnerApprovalForMedia(product), false);
    assert.equal(product.status, 'active');
  });

  it('clamps the product escrow hold window', () => {
    const previous = process.env.PRODUCT_ESCROW_HOLD_DAYS;
    process.env.PRODUCT_ESCROW_HOLD_DAYS = '12';
    assert.equal(productEscrowHoldDays(), 12);
    process.env.PRODUCT_ESCROW_HOLD_DAYS = '99';
    assert.equal(productEscrowHoldDays(), 60);
    process.env.PRODUCT_ESCROW_HOLD_DAYS = previous;
  });
});

describe('listing pause safety', () => {
  it('is a no-op without a product id', async () => {
    const result = await pausePublishedListings({ product: null, reason: 'changed' });
    assert.deepEqual(result, { paused: 0, notified: 0 });
  });
});

describe('admin product pricing preview', () => {
  it('returns the documented healthy contribution for the activation product', async () => {
    const res = response();
    await previewProductPricing({
      body: {
        pricingMode: 'direct',
        price: 38000,
        commissionable: true,
        mentorBonus: 1000,
        costBreakdown: {
          manufacturing: 16000,
          lastMileShipping: 3000,
          handling: 2000,
          acquisitionAllowance: 6000,
        },
      },
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.platformContribution, 4604);
    assert.equal(res.body.data.canPublish, true);
  });

  it('reports a loss-making preview without throwing', async () => {
    const res = response();
    await previewProductPricing({
      body: {
        pricingMode: 'direct',
        price: 38000,
        commissionable: true,
        mentorBonus: 1000,
        costBreakdown: {
          manufacturing: 20000,
          lastMileShipping: 3000,
          handling: 2000,
          acquisitionAllowance: 8000,
        },
      },
    }, res);

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.data.platformContribution, -596);
    assert.equal(res.body.data.canPublish, false);
    assert.equal(res.body.data.status, 'blocked');
  });
});
