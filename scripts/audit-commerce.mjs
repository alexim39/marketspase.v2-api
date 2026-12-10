#!/usr/bin/env node
/**
 * Commerce integrity audit and safe backfill.
 *
 * Read-only by default. It inspects supplier escrow, store escrow, listing
 * stock, supplier visibility, missing product references and ledger types.
 *
 * Usage:
 *   npm run audit:commerce
 *   npm run audit:commerce -- --json
 *   npm run audit:commerce -- --apply-safe
 *
 * `--apply-safe` only writes semantics-preserving, idempotent fixes:
 *   - schedules a release date for held escrows that never had one
 *   - marks legacy paid store orders as `paymentFeePolicy: partner`
 * It never changes prices, stock, order statuses or approvals.
 */
import 'dotenv/config';
import mongoose from 'mongoose';
import { collectCommerceSnapshot, escrowReleaseAtFor } from '../src/jobs/commerce-health.js';

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const asJson = hasFlag('--json');
const applySafe = hasFlag('--apply-safe') || String(process.env.APPLY ?? '') === '1';
const failOnIssues = hasFlag('--fail-on-issues');

const clampDays = (value, fallback = 7) => {
  const number = Number(value ?? fallback);
  return Math.min(Math.max(Number.isFinite(number) ? Math.round(number) : fallback, 0), 60);
};

const productHoldDays = clampDays(process.env.PRODUCT_ESCROW_HOLD_DAYS, 7);
const storeHoldDays = clampDays(process.env.STORE_ESCROW_HOLD_DAYS, 7);

const mongoUri = process.env.MONGODB_URI
  || (process.env.MONGODB_USERNAME
    ? `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.ab5nviz.mongodb.net/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`
    : '');

const missingReleaseAt = {
  'escrow.status': 'held',
  $or: [
    { 'escrow.releaseAt': null },
    { 'escrow.releaseAt': { $exists: false } },
  ],
};

const applySafeBackfills = async (db) => {
  const carts = db.collection('carts');
  const storeOrders = db.collection('store_orders');
  const result = {
    productReleaseDatesScheduled: 0,
    storeReleaseDatesScheduled: 0,
    legacyFeePoliciesMarked: 0,
  };

  const productOrders = await carts.find({
    supplierType: 'partner',
    orderStatus: 'Fulfilled',
    ...missingReleaseAt,
  }).project({
    orderNumber: 1, supplierAmount: 1, fulfilledAt: 1, updatedAt: 1, createdAt: 1, 'escrow.heldAt': 1,
  }).toArray();

  for (const order of productOrders) {
    const releaseAt = escrowReleaseAtFor(order, productHoldDays, {
      dateFields: ['escrow.heldAt', 'fulfilledAt', 'updatedAt', 'createdAt'],
    });
    const updated = await carts.updateOne(
      { _id: order._id, 'escrow.status': 'held', ...missingReleaseAt },
      { $set: { 'escrow.releaseAt': releaseAt, 'escrow.note': 'Release date backfilled from fulfilment' } },
    );
    result.productReleaseDatesScheduled += updated.modifiedCount ?? 0;
  }

  const deliveredOrders = await storeOrders.find({
    status: 'delivered',
    ...missingReleaseAt,
  }).project({
    reference: 1, orderNumber: 1, deliveredAt: 1, updatedAt: 1, createdAt: 1,
  }).toArray();

  for (const order of deliveredOrders) {
    const releaseAt = escrowReleaseAtFor(order, storeHoldDays, {
      dateFields: ['deliveredAt', 'updatedAt', 'createdAt'],
    });
    const updated = await storeOrders.updateOne(
      { _id: order._id, status: 'delivered', 'escrow.status': 'held', ...missingReleaseAt },
      {
        $set: {
          'escrow.releaseAt': releaseAt,
          'escrow.note': 'Release date backfilled from delivery',
        },
      },
    );
    result.storeReleaseDatesScheduled += updated.modifiedCount ?? 0;
  }

  const legacy = await storeOrders.updateMany(
    {
      'payment.status': 'paid',
      'amounts.paymentFeePolicy': { $exists: false },
    },
    {
      $set: {
        'amounts.paymentFeePolicy': 'partner',
        'amounts.feePolicyBackfilledAt': new Date(),
      },
    },
  );
  result.legacyFeePoliciesMarked = legacy.modifiedCount ?? 0;

  return result;
};

const buildIssues = (snapshot) => [
  {
    key: 'PRODUCT_ESCROW_MISSING_RELEASE',
    count: snapshot.productEscrow.heldMissingReleaseAt,
    detail: 'Fulfilled partner-product escrows held without a release date',
  },
  {
    key: 'STORE_ESCROW_MISSING_RELEASE',
    count: snapshot.storeEscrow.deliveredHeldMissingReleaseAt,
    detail: 'Delivered store orders held without a release date',
  },
  {
    key: 'ESCROW_MISSING_AMOUNT',
    count: snapshot.productEscrow.heldMissingAmount,
    detail: 'Held supplier escrows with no payout amount',
  },
  {
    key: 'ESCROW_OVERDUE',
    count: snapshot.productEscrow.heldOverdue + snapshot.storeEscrow.deliveredHeldOverdue,
    detail: 'Held escrows past their scheduled release date',
  },
  {
    key: 'LISTING_STOCK_OVERHANG',
    count: snapshot.listings.stockOverhangProducts,
    detail: 'Products whose total listed store stock exceeds supplier stock',
  },
  {
    key: 'INVALID_PUBLISHED_LISTINGS',
    count: snapshot.listings.invalidPublishedListings,
    detail: 'Published listings whose catalog product is not sellable',
  },
  {
    key: 'SUSPENDED_SUPPLIER_PRODUCTS',
    count: snapshot.suppliers.suspendedWithLiveProducts,
    detail: 'Live partner products with suspended, unverified or missing suppliers',
  },
  {
    key: 'MISSING_PRODUCT_REFS',
    count: snapshot.orders.missingStoreOrderProductRefs
      + snapshot.orders.missingProductOrderProductRefs
      + snapshot.orders.missingStoreListingProductRefs,
    detail: 'Order or listing rows pointing at products that no longer exist',
  },
  {
    key: 'ZERO_MARGIN_ORDERS',
    count: snapshot.orders.zeroMarginStoreOrders,
    detail: 'Paid store orders with zero reseller margin',
  },
  {
    key: 'INVALID_ESCROW_LEDGER_TYPES',
    count: snapshot.ledger.invalidTypes,
    detail: 'Store escrow ledger rows with types outside the schema enum',
  },
].filter((issue) => issue.count > 0);

const printHuman = (snapshot, issues, applied) => {
  console.log(`MarketSpase commerce audit at ${snapshot.generatedAt}`);
  console.log('');
  console.log('Escrow');
  console.log(`- Partner product escrow held: ${snapshot.productEscrow.held}`);
  console.log(`  missing release date: ${snapshot.productEscrow.heldMissingReleaseAt}`);
  console.log(`  missing payout amount: ${snapshot.productEscrow.heldMissingAmount}`);
  console.log(`  overdue: ${snapshot.productEscrow.heldOverdue}`);
  console.log(`- Store escrow held: ${snapshot.storeEscrow.held} (delivered: ${snapshot.storeEscrow.deliveredHeld})`);
  console.log(`  missing release date: ${snapshot.storeEscrow.deliveredHeldMissingReleaseAt}`);
  console.log(`  overdue: ${snapshot.storeEscrow.deliveredHeldOverdue}`);
  console.log('');
  console.log('Orders');
  console.log(`- Legacy paid orders missing fee policy: ${snapshot.orders.legacyMissingFeePolicy}`);
  console.log(`- Zero-margin paid store orders: ${snapshot.orders.zeroMarginStoreOrders}`);
  console.log(`- Missing product references: ${snapshot.orders.missingStoreOrderProductRefs} store-order, `
    + `${snapshot.orders.missingProductOrderProductRefs} product-order, `
    + `${snapshot.orders.missingStoreListingProductRefs} listing`);
  console.log('');
  console.log('Listings and suppliers');
  console.log(`- Paused listings: ${snapshot.listings.paused}`);
  console.log(`- Published with zero stock: ${snapshot.listings.publishedZeroStock}`);
  console.log(`- Partner listings with stock 100: ${snapshot.listings.withStock100}`);
  console.log(`- Stock overhang products: ${snapshot.listings.stockOverhangProducts}`);
  console.log(`- Invalid published listings: ${snapshot.listings.invalidPublishedListings}`);
  console.log(`- Suspended suppliers with live products: ${snapshot.suppliers.suspendedWithLiveProducts}`);
  console.log(`- Invalid escrow ledger types: ${snapshot.ledger.invalidTypes}`);
  console.log('');

  if (applied) {
    console.log('Safe backfills applied');
    console.log(`- Product escrow release dates scheduled: ${applied.productReleaseDatesScheduled}`);
    console.log(`- Store escrow release dates scheduled: ${applied.storeReleaseDatesScheduled}`);
    console.log(`- Legacy fee policies marked: ${applied.legacyFeePoliciesMarked}`);
    console.log('');
  }

  if (issues.length === 0) {
    console.log('No actionable integrity issues found.');
    return;
  }
  console.log('Actionable issues');
  for (const issue of issues) {
    console.log(`- [${issue.key}] ${issue.count} - ${issue.detail}`);
  }
};

const main = async () => {
  if (!mongoUri) throw new Error('MONGODB_URI (or MONGODB_USERNAME) is required');
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 15000,
    maxPoolSize: 2,
    autoIndex: false,
  });
  const db = mongoose.connection.db;
  const before = await collectCommerceSnapshot(db, { sampleLimit: 5 });
  let applied = null;
  if (applySafe) applied = await applySafeBackfills(db);
  const snapshot = applySafe
    ? await collectCommerceSnapshot(db, { sampleLimit: 5 })
    : before;
  const issues = buildIssues(snapshot);

  if (asJson) {
    console.log(JSON.stringify({
      mode: applySafe ? 'apply-safe' : 'dry-run',
      snapshot,
      issues,
      applied,
    }, null, 2));
  } else {
    printHuman(snapshot, issues, applied);
  }
  return failOnIssues && issues.length > 0 ? 1 : 0;
};

main()
  .then((code) => { process.exitCode = code; })
  .catch((error) => {
    console.error(`commerce audit failed: ${error?.message ?? error}`);
    process.exitCode = 2;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect().catch(() => null);
    }
  });
