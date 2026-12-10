/**
 * Read-only commerce integrity snapshot.
 *
 * The audit script and the ops checker both use this collector. It only
 * reads collections and never mutates data. Safe backfills live in
 * `scripts/audit-commerce.mjs` behind an explicit flag.
 */

export const ESCROW_LEDGER_TYPES = Object.freeze([
  'customer_payment',
  'service_fee',
  'payment_fee',
  'partner_pending',
  'partner_release',
  'supplier_pending',
  'supplier_release',
  'platform_margin',
  'refund',
]);

const MAX_TIME_MS = 5000;

const count = async (collection, filter = {}) => {
  try {
    return await collection.countDocuments(filter, { maxTimeMS: MAX_TIME_MS });
  } catch {
    return 0;
  }
};

const aggregateCount = async (collection, pipeline) => {
  try {
    const rows = await collection.aggregate(
      [...pipeline, { $count: 'total' }],
      { maxTimeMS: MAX_TIME_MS },
    ).toArray();
    return Number(rows[0]?.total) || 0;
  } catch {
    return 0;
  }
};

const aggregateSample = async (collection, pipeline, limit) => {
  try {
    return await collection.aggregate(
      [...pipeline, { $limit: Math.max(1, limit) }],
      { maxTimeMS: MAX_TIME_MS },
    ).toArray();
  } catch {
    return [];
  }
};

const sample = async (collection, filter, projection, limit) => {
  try {
    return await collection.find(filter, { projection })
      .limit(Math.max(1, limit))
      .maxTimeMS(MAX_TIME_MS)
      .toArray();
  } catch {
    return [];
  }
};

const missingReleaseAt = {
  $or: [
    { 'escrow.releaseAt': null },
    { 'escrow.releaseAt': { $exists: false } },
  ],
};

/**
 * @param {import('mongodb').Db} db
 * @param {{now?: Date, sampleLimit?: number}} options
 */
export const collectCommerceSnapshot = async (db, { now = new Date(), sampleLimit = 3 } = {}) => {
  const products = db.collection('products');
  const carts = db.collection('carts');
  const storeProducts = db.collection('store_products');
  const storeOrders = db.collection('store_orders');
  const escrowLedger = db.collection('store_escrow_ledger');
  const productEvents = db.collection('product_events');
  const dayAgo = new Date(new Date(now).getTime() - 24 * 60 * 60 * 1000);

  const productHeldBase = {
    supplierType: 'partner',
    orderStatus: 'Fulfilled',
    'escrow.status': 'held',
  };
  const storeHeldBase = {
    'escrow.status': 'held',
    status: { $in: ['paid', 'processing', 'shipped', 'delivered'] },
  };
  const storeDeliveredHeldBase = {
    'escrow.status': 'held',
    status: 'delivered',
  };

  const [
    productEscrowHeld,
    productEscrowHeldMissingReleaseAt,
    productEscrowHeldOverdue,
    productEscrowHeldMissingAmount,
    storeEscrowHeld,
    storeEscrowDeliveredHeld,
    storeEscrowHeldMissingReleaseAt,
    storeEscrowHeldOverdue,
    legacyStoreOrdersMissingFeePolicy,
    zeroMarginStoreOrders,
    pausedListings,
    publishedZeroStockListings,
    listingsWithStock100,
    invalidLedgerTypes,
    missingStoreOrderProductRefs,
    missingProductOrderProductRefs,
    missingStoreListingProductRefs,
    splitCheckoutPartialFailures24h,
    productEscrowSamples,
    storeEscrowSamples,
    ledgerSamples,
    missingRefSamples,
  ] = await Promise.all([
    count(carts, productHeldBase),
    count(carts, { ...productHeldBase, ...missingReleaseAt }),
    count(carts, { ...productHeldBase, 'escrow.releaseAt': { $lte: now } }),
    count(carts, {
      ...productHeldBase,
      $or: [{ supplierAmount: null }, { supplierAmount: { $lte: 0 } }],
    }),
    count(storeOrders, storeHeldBase),
    count(storeOrders, storeDeliveredHeldBase),
    count(storeOrders, { ...storeDeliveredHeldBase, ...missingReleaseAt }),
    count(storeOrders, { ...storeDeliveredHeldBase, 'escrow.releaseAt': { $lte: now } }),
    count(storeOrders, {
      'payment.status': 'paid',
      'amounts.paymentFeePolicy': { $exists: false },
    }),
    count(storeOrders, {
      'payment.status': 'paid',
      status: { $in: ['paid', 'processing', 'shipped', 'delivered'] },
      'escrow.status': { $in: ['held', 'released'] },
      'amounts.partnerPendingKobo': { $lte: 0 },
    }),
    count(storeProducts, { status: 'paused' }),
    count(storeProducts, { status: 'published', stock: { $lte: 0 } }),
    count(storeProducts, { supplierType: 'partner', stock: 100 }),
    count(escrowLedger, { type: { $nin: ESCROW_LEDGER_TYPES } }),
    aggregateCount(storeOrders, [
      { $unwind: '$items' },
      { $lookup: { from: 'products', localField: 'items.productId', foreignField: '_id', as: 'catalog' } },
      { $match: { $expr: { $eq: [{ $size: '$catalog' }, 0] } } },
    ]),
    aggregateCount(carts, [
      { $unwind: '$products' },
      { $lookup: { from: 'products', localField: 'products.product', foreignField: '_id', as: 'catalog' } },
      {
        $match: {
          $expr: {
            $and: [
              { $eq: [{ $size: '$catalog' }, 0] },
              { $ne: [{ $ifNull: ['$products.product', null] }, null] },
            ],
          },
        },
      },
    ]),
    aggregateCount(storeProducts, [
      { $lookup: { from: 'products', localField: 'productId', foreignField: '_id', as: 'catalog' } },
      {
        $match: {
          $expr: {
            $and: [
              { $eq: [{ $size: '$catalog' }, 0] },
              { $ne: [{ $ifNull: ['$productId', null] }, null] },
            ],
          },
        },
      },
    ]),
    count(productEvents, {
      event: 'checkout_split_partial_failure',
      createdAt: { $gte: dayAgo },
    }),
    sample(carts, { ...productHeldBase, ...missingReleaseAt }, {
      orderNumber: 1, supplierId: 1, supplierAmount: 1, 'escrow.status': 1, 'escrow.releaseAt': 1,
    }, sampleLimit),
    sample(storeOrders, { ...storeDeliveredHeldBase, ...missingReleaseAt }, {
      reference: 1, orderNumber: 1, partnerId: 1, supplierId: 1, deliveredAt: 1, 'escrow.releaseAt': 1,
    }, sampleLimit),
    sample(escrowLedger, { type: { $nin: ESCROW_LEDGER_TYPES } }, {
      orderId: 1, reference: 1, partnerId: 1, type: 1, amountKobo: 1,
    }, sampleLimit),
    sample(storeOrders, {
      $or: [
        { items: { $elemMatch: { productId: null } } },
        { items: { $elemMatch: { productId: { $exists: false } } } },
      ],
    }, { reference: 1, orderNumber: 1, 'items.productId': 1 }, sampleLimit),
  ]);

  const supplierProductBase = [
    { $match: { supplierType: 'partner', status: 'active', deletedAt: null } },
    { $lookup: { from: 'partners', localField: 'supplierId', foreignField: '_id', as: 'supplier' } },
    { $unwind: { path: '$supplier', preserveNullAndEmptyArrays: true } },
    {
      $match: {
        $expr: {
          $or: [
            { $eq: [{ $ifNull: ['$supplier._id', null] }, null] },
            { $ne: [{ $ifNull: ['$supplier.accountState', ''] }, 'partner'] },
            { $ne: [{ $ifNull: ['$supplier.kycStatus', ''] }, 'verified'] },
            { $ne: [{ $ifNull: ['$supplier.suspendedAt', null] }, null] },
          ],
        },
      },
    },
  ];

  const listingSellableBase = [
    { $match: { status: 'published' } },
    { $lookup: { from: 'products', localField: 'productId', foreignField: '_id', as: 'catalog' } },
    { $unwind: { path: '$catalog', preserveNullAndEmptyArrays: true } },
    { $lookup: { from: 'partners', localField: 'catalog.supplierId', foreignField: '_id', as: 'supplier' } },
    { $unwind: { path: '$supplier', preserveNullAndEmptyArrays: true } },
    {
      $match: {
        $expr: {
          $or: [
            { $eq: [{ $ifNull: ['$catalog._id', null] }, null] },
            { $in: [{ $ifNull: ['$catalog.status', 'missing'] }, ['draft', 'inactive', 'archived', 'missing']] },
            { $ne: [{ $ifNull: ['$catalog.approvalStatus', 'approved'] }, 'approved'] },
            {
              $and: [
                { $eq: [{ $ifNull: ['$catalog.supplierType', 'platform'] }, 'partner'] },
                {
                  $or: [
                    { $eq: [{ $ifNull: ['$supplier._id', null] }, null] },
                    { $ne: [{ $ifNull: ['$supplier.accountState', ''] }, 'partner'] },
                    { $ne: [{ $ifNull: ['$supplier.kycStatus', ''] }, 'verified'] },
                    { $ne: [{ $ifNull: ['$supplier.suspendedAt', null] }, null] },
                  ],
                },
              ],
            },
          ],
        },
      },
    },
  ];

  const stockOverhangBase = [
    { $match: { supplierType: 'partner', status: { $in: ['published', 'paused'] } } },
    { $lookup: { from: 'products', localField: 'productId', foreignField: '_id', as: 'catalog' } },
    { $unwind: { path: '$catalog', preserveNullAndEmptyArrays: true } },
    {
      $match: {
        $expr: {
          $and: [
            { $isNumber: '$catalog.stock' },
            { $gt: ['$stock', { $ifNull: ['$catalog.stock', 0] }] },
          ],
        },
      },
    },
    {
      $group: {
        _id: '$productId',
        name: { $first: '$catalog.name' },
        supplierName: { $first: '$catalog.supplierName' },
        supplierStock: { $first: '$catalog.stock' },
        listedStock: { $sum: '$stock' },
        listings: { $sum: 1 },
      },
    },
    { $match: { $expr: { $gt: ['$listedStock', '$supplierStock'] } } },
    {
      $project: {
        _id: 1, name: 1, supplierName: 1, supplierStock: 1, listedStock: 1, listings: 1,
      },
    },
  ];

  const [
    suspendedSupplierProducts,
    invalidPublishedListings,
    stockOverhangProducts,
    suspendedSupplierSamples,
    invalidListingSamples,
    stockOverhangSamples,
  ] = await Promise.all([
    aggregateCount(products, supplierProductBase),
    aggregateCount(storeProducts, listingSellableBase),
    aggregateCount(storeProducts, stockOverhangBase),
    aggregateSample(products, supplierProductBase, sampleLimit),
    aggregateSample(storeProducts, listingSellableBase, sampleLimit),
    aggregateSample(storeProducts, stockOverhangBase, sampleLimit),
  ]);

  return {
    generatedAt: new Date(now).toISOString(),
    productEscrow: {
      held: productEscrowHeld,
      heldMissingReleaseAt: productEscrowHeldMissingReleaseAt,
      heldOverdue: productEscrowHeldOverdue,
      heldMissingAmount: productEscrowHeldMissingAmount,
      samples: productEscrowSamples,
    },
    storeEscrow: {
      held: storeEscrowHeld,
      deliveredHeld: storeEscrowDeliveredHeld,
      deliveredHeldMissingReleaseAt: storeEscrowHeldMissingReleaseAt,
      deliveredHeldOverdue: storeEscrowHeldOverdue,
      samples: storeEscrowSamples,
    },
    orders: {
      legacyMissingFeePolicy: legacyStoreOrdersMissingFeePolicy,
      zeroMarginStoreOrders,
      missingStoreOrderProductRefs,
      missingProductOrderProductRefs,
      missingStoreListingProductRefs,
      splitCheckoutPartialFailures24h,
      samples: missingRefSamples,
    },
    listings: {
      paused: pausedListings,
      publishedZeroStock: publishedZeroStockListings,
      withStock100: listingsWithStock100,
      stockOverhangProducts,
      invalidPublishedListings,
      samples: {
        stockOverhang: stockOverhangSamples,
        invalid: invalidListingSamples,
      },
    },
    suppliers: {
      suspendedWithLiveProducts: suspendedSupplierProducts,
      samples: suspendedSupplierSamples,
    },
    ledger: {
      invalidTypes: invalidLedgerTypes,
      samples: ledgerSamples,
    },
  };
};

/** Naive safe release date used by the audit backfill. */
export const escrowReleaseAtFor = (row, holdDays, { dateFields = [] } = {}) => {
  const days = Math.min(Math.max(Number(holdDays) || 0, 0), 60);
  const candidates = dateFields
    .map((field) => new Date(field.split('.').reduce((value, key) => value?.[key], row) ?? NaN))
    .filter((date) => !Number.isNaN(date.getTime()));
  const base = candidates[0] ?? new Date();
  return new Date(base.getTime() + days * 24 * 60 * 60 * 1000);
};

export default collectCommerceSnapshot;
