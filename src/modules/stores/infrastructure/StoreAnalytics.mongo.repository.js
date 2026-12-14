import mongoose from 'mongoose';
import { NotFoundException, ValidationException } from '../../../shared/domain/AppError.js';
import { PartnersModel } from '../../identity-access/infrastructure/Auth.models.js';
import {
  StoreAnalyticsEventModel,
  StoreCustomerLeadModel,
  StoreModel,
  StoreOrderModel,
  StoreProductModel,
} from './Store.models.js';
import { buildSearchVocabulary, expandSearchQuery } from '../domain/StoreSearch.js';

const hasId = (value) => /^[a-fA-F0-9]{24}$/.test(String(value ?? ''));
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const escapeRegex = (value) => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const searchTokenRegex = (value) => new RegExp(`\\b${escapeRegex(value)}(?:s|es)?\\b`, 'i');
const round = (value) => Math.round((Number(value) || 0) * 100) / 100;
const rate = (num, den) => (den > 0 ? Math.round((num / den) * 1000) / 10 : null);

const encodeCursor = (at, id) => Buffer.from(JSON.stringify({
  at: new Date(at).toISOString(),
  id: String(id),
})).toString('base64url');

const decodeCursor = (cursor) => {
  if (!cursor) return null;
  try {
    const raw = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
    const at = new Date(raw?.at);
    if (!raw?.id || Number.isNaN(at.getTime()) || !hasId(raw.id)) return null;
    return { at, id: new mongoose.Types.ObjectId(String(raw.id)) };
  } catch {
    return null;
  }
};

const publicProduct = (row) => ({
  id: String(row._id),
  productId: String(row.productId ?? ''),
  name: row.name,
  image: row.image ?? '',
  images: row.images ?? [],
  category: row.category ?? 'Essentials',
  shortDesc: row.shortDesc ?? '',
  description: row.description ?? '',
  retailPrice: Number(row.retailPrice) || 0,
  compareAtPrice: Number(row.compareAtPrice) || 0,
  optionName: row.optionName ?? '',
  optionName2: row.optionName2 ?? '',
  variants: (row.variants ?? []).map((variant) => ({
    id: String(variant.id),
    value: variant.value ?? '',
    value2: variant.value2 ?? '',
    price: Number(variant.price) || 0,
    compareAtPrice: Number(variant.compareAtPrice) || 0,
    stock: Number(variant.stock) || 0,
    soldCount: Number(variant.soldCount) || 0,
    media: (variant.media ?? []).map((item) => ({
      type: item.type === 'video' ? 'video' : 'image',
      url: item.url ?? '',
      thumbnailUrl: item.thumbnailUrl ?? '',
      width: item.width ?? null,
      height: item.height ?? null,
      duration: item.duration ?? null,
      order: Number(item.order) || 0,
    })),
  })),
  stock: Number(row.stock) || 0,
  lowStockThreshold: Number(row.lowStockThreshold ?? 5),
  soldCount: Number(row.soldCount) || 0,
  ratingAvg: round(row.ratingAvg),
  ratingCount: Number(row.ratingCount) || 0,
  status: row.status,
  fulfilmentMode: row.fulfilmentMode ?? 'store',
  supplier: row.supplierType === 'partner'
    ? {
      id: String(row.supplierId ?? ''),
      name: row.supplierName ?? '',
      type: 'partner',
      fulfilmentMode: row.fulfilmentMode ?? 'supplier_drop_ship',
    }
    : { id: null, name: 'MarketSpase', type: 'platform', fulfilmentMode: 'store' },
  store: {
    slug: row.store?.slug ?? '',
    name: row.store?.name ?? '',
    logo: row.store?.logo ?? '',
    deliveryFee: Number(row.store?.deliveryFee) || 0,
    freeDeliveryThreshold: Number(row.store?.freeDeliveryThreshold) || 0,
    pickupEnabled: row.store?.pickupEnabled === true,
    deliveryEstimate: row.store?.deliveryEstimate ?? '',
    deliveryZones: (row.store?.deliveryZones ?? []).map((zone) => ({
      states: (zone.states ?? []).map((value) => String(value ?? '').trim()).filter(Boolean),
      fee: Number(zone.fee) || 0,
    })),
    location: row.store?.location ?? null,
  },
});

const SEARCH_VOCABULARY_TTL_MS = 5 * 60 * 1000;
let searchVocabularyCache = { at: 0, words: [] };

const searchVocabulary = async () => {
  if (Date.now() - searchVocabularyCache.at < SEARCH_VOCABULARY_TTL_MS) {
    return searchVocabularyCache.words;
  }
  const rows = await StoreProductModel.find({ status: 'published', stock: { $gt: 0 } })
    .select('name category shortDesc')
    .limit(2000)
    .lean();
  const words = buildSearchVocabulary(rows);
  searchVocabularyCache = { at: Date.now(), words };
  return words;
};

export class StoreAnalyticsRepository {
  async searchProducts({
    q = '',
    category = '',
    state = '',
    city = '',
    minPrice = null,
    maxPrice = null,
    minRating = null,
    sort = 'relevance',
    limit = 24,
    cursor = null,
  } = {}) {
    const size = Math.min(Math.max(Number(limit) || 24, 1), 48);
    const match = { status: 'published', stock: { $gt: 0 } };
    const query = text(q, 120);
    const cleanCategory = text(category, 80);
    if (cleanCategory) match.category = cleanCategory;
    if (minPrice !== null && Number.isFinite(Number(minPrice))) {
      match.retailPrice = { ...(match.retailPrice ?? {}), $gte: Number(minPrice) };
    }
    if (maxPrice !== null && Number.isFinite(Number(maxPrice))) {
      match.retailPrice = { ...(match.retailPrice ?? {}), $lte: Number(maxPrice) };
    }
    if (minRating !== null && Number(minRating) > 0) {
      match.ratingAvg = { $gte: Number(minRating) };
    }
    let didYouMean = '';
    if (query) {
      const expanded = expandSearchQuery(query, await searchVocabulary());
      didYouMean = expanded.didYouMean;
      const tokenConditions = expanded.tokens.map((token) => {
        const alternatives = expanded.alternatives[token] ?? [token];
        const regexes = alternatives.map(searchTokenRegex);
        return {
          $or: regexes.flatMap((regex) => [
            { name: regex },
            { shortDesc: regex },
            { description: regex },
            { category: regex },
          ]),
        };
      });
      if (tokenConditions.length > 0) match.$and = [...(match.$and ?? []), ...tokenConditions];
    }
    const baseMatch = { ...match };
    const after = decodeCursor(cursor);
    if (after) {
      match.$and = [
        ...(match.$and ?? []),
        {
          $or: [
            { createdAt: { $lt: after.at } },
            { createdAt: after.at, _id: { $lt: after.id } },
          ],
        },
      ];
    }

    const orderBy = sort === 'price_asc'
      ? { retailPrice: 1, createdAt: -1, _id: -1 }
      : sort === 'price_desc'
        ? { retailPrice: -1, createdAt: -1, _id: -1 }
        : sort === 'rating'
          ? { ratingAvg: -1, ratingCount: -1, createdAt: -1, _id: -1 }
          : query
            ? { soldCount: -1, createdAt: -1, _id: -1 }
            : { createdAt: -1, _id: -1 };

    const rows = await StoreProductModel.aggregate([
      { $match: match },
      {
        $lookup: {
          from: StoreModel.collection.name,
          let: { storeId: '$storeId' },
          pipeline: [
            { $match: { $expr: { $eq: ['$_id', '$$storeId'] }, status: 'published', paused: { $ne: true } } },
            {
              $project: {
                slug: 1, name: 1, logo: 1, deliveryFee: 1, freeDeliveryThreshold: 1,
                pickupEnabled: 1, deliveryEstimate: 1, deliveryZones: 1, location: 1, partnerId: 1,
              },
            },
          ],
          as: 'store',
        },
      },
      { $unwind: '$store' },
      {
        $lookup: {
          from: PartnersModel.collection.name,
          let: { ownerId: '$store.partnerId' },
          pipeline: [
            { $match: { $expr: { $eq: ['$_id', '$$ownerId'] } } },
            { $project: { accountState: 1, kycStatus: 1, suspendedAt: 1 } },
          ],
          as: 'owner',
        },
      },
      { $unwind: '$owner' },
      {
        $match: {
          $expr: {
            $and: [
              { $eq: [{ $ifNull: ['$owner.suspendedAt', null] }, null] },
              {
                $or: [
                  { $eq: ['$owner.kycStatus', 'verified'] },
                  {
                    $and: [
                      { $eq: [{ $ifNull: ['$owner.kycStatus', null] }, null] },
                      { $ne: [{ $ifNull: ['$owner.accountState', 'partner'] }, 'member'] },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      ...(state || city ? [{
        $addFields: {
          proximityScore: {
            $add: [
              ...(state ? [{
                $cond: [
                  { $eq: [{ $toLower: { $ifNull: ['$store.location.state', ''] } }, state.toLowerCase()] },
                  2,
                  0,
                ],
              }] : []),
              ...(city ? [{
                $cond: [
                  { $eq: [{ $toLower: { $ifNull: ['$store.location.city', ''] } }, city.toLowerCase()] },
                  1,
                  0,
                ],
              }] : []),
              0,
            ],
          },
        },
      }, { $sort: { proximityScore: -1, ...orderBy } }] : [{ $sort: orderBy }]),
      { $limit: size + 1 },
    ]);

    const hasMore = rows.length > size;
    const page = hasMore ? rows.slice(0, size) : rows;
    const last = page[page.length - 1];
    const facetRows = await StoreProductModel.aggregate([
      { $match: baseMatch },
      { $group: { _id: '$category', count: { $sum: 1 } } },
      { $sort: { count: -1, _id: 1 } },
      { $limit: 30 },
    ]);
    return {
      data: page.map(publicProduct),
      meta: {
        count: page.length,
        limit: size,
        hasMore,
        nextCursor: hasMore && last ? encodeCursor(last.createdAt, last._id) : null,
        didYouMean,
        facets: {
          categories: (facetRows ?? []).map((row) => ({
            value: String(row._id ?? 'Essentials'),
            count: Number(row.count) || 0,
          })),
        },
      },
    };
  }

  async productCategories() {
    const rows = await StoreProductModel.distinct('category', {
      status: 'published',
      stock: { $gt: 0 },
    });
    return (rows ?? [])
      .map((value) => String(value ?? '').trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));
  }

  async recordEvent({ type, slug, productId = null, sessionKey, channel = '', referrer = '', path = '' }) {
    const store = await StoreModel.findOne({
      slug: text(slug, 80).toLowerCase(),
      status: 'published',
    }).select('_id partnerId').lean();
    if (!store) throw new NotFoundException('Store not found');
    if (productId) {
      if (!hasId(productId)) throw new ValidationException('Invalid product');
      const product = await StoreProductModel.findOne({
        _id: productId,
        storeId: store._id,
        status: 'published',
      }).select('_id').lean();
      if (!product) throw new NotFoundException('Product not found');
    }
    await StoreAnalyticsEventModel.create({
      storeId: store._id,
      partnerId: store.partnerId,
      type,
      productId: productId || null,
      sessionKey: text(sessionKey, 80),
      channel: text(channel, 40),
      referrer: text(referrer, 500),
      path: text(path, 300),
      createdAt: new Date(),
    });
    return { recorded: true };
  }

  async getPartnerAnalytics(partnerId, { days = 30 } = {}) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    const windowDays = Math.min(Math.max(Number(days) || 30, 7), 180);
    const since = new Date(Date.now() - windowDays * 86400000);
    const store = await StoreModel.findOne({ partnerId })
      .select('_id slug name status deliveryFee freeDeliveryThreshold pickupEnabled')
      .lean();
    if (!store) throw new NotFoundException('Store not found');

    const [storeViews, productViews, addToCart, orderRows, productRows, lowStock, pendingFulfilment, abandoned, leadSummary, eventProductViews, eventChannels, orderChannels] = await Promise.all([
      StoreAnalyticsEventModel.aggregate([
        { $match: { storeId: store._id, type: 'store_view', createdAt: { $gte: since } } },
        { $group: { _id: '$sessionKey' } },
        { $count: 'count' },
      ]),
      StoreAnalyticsEventModel.aggregate([
        { $match: { storeId: store._id, type: 'product_view', createdAt: { $gte: since } } },
        { $group: { _id: { session: '$sessionKey', product: '$productId' } } },
        { $count: 'count' },
      ]),
      StoreAnalyticsEventModel.aggregate([
        { $match: { storeId: store._id, type: 'add_to_cart', createdAt: { $gte: since } } },
        { $count: 'count' },
      ]),
      StoreOrderModel.aggregate([
        {
          $match: {
            storeId: store._id,
            'payment.status': 'paid',
            createdAt: { $gte: since },
          },
        },
        {
          $group: {
            _id: null,
            orders: { $sum: 1 },
            merchandiseKobo: { $sum: '$amounts.merchandiseKobo' },
            earningsKobo: { $sum: '$amounts.partnerPendingKobo' },
            deliveryKobo: { $sum: '$amounts.deliveryKobo' },
          },
        },
      ]),
      StoreOrderModel.aggregate([
        {
          $match: {
            storeId: store._id,
            'payment.status': 'paid',
            createdAt: { $gte: since },
          },
        },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.storeProductId',
            units: { $sum: '$items.quantity' },
            revenueKobo: { $sum: '$items.lineTotalKobo' },
          },
        },
        { $sort: { revenueKobo: -1, units: -1 } },
        { $limit: 8 },
        {
          $lookup: {
            from: StoreProductModel.collection.name,
            localField: '_id',
            foreignField: '_id',
            as: 'product',
          },
        },
        { $unwind: { path: '$product', preserveNullAndEmptyArrays: true } },
      ]),
      StoreProductModel.countDocuments({
        storeId: store._id,
        status: 'published',
        stock: { $gt: 0 },
        $expr: { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] },
      }),
      StoreOrderModel.countDocuments({
        storeId: store._id,
        status: { $in: ['paid', 'processing', 'shipped'] },
      }),
      StoreCustomerLeadModel.countDocuments({
        partnerId: store.partnerId,
        lastCheckoutAt: { $gte: new Date(Date.now() - 7 * 86400000) },
        $expr: { $gt: ['$checkoutCount', '$paidOrders'] },
      }),
      StoreCustomerLeadModel.aggregate([
        { $match: { partnerId: store.partnerId, paidOrders: { $gte: 1 } } },
        {
          $group: {
            _id: null,
            buyers: { $sum: 1 },
            repeat: { $sum: { $cond: [{ $gte: ['$paidOrders', 2] }, 1, 0] } },
            recovered: {
              $sum: {
                $cond: [
                  { $gte: ['$recoveredAt', since] },
                  1,
                  0,
                ],
              },
            },
          },
        },
      ]),
      StoreAnalyticsEventModel.aggregate([
        { $match: { storeId: store._id, type: 'product_view', createdAt: { $gte: since } } },
        {
          $group: {
            _id: '$productId',
            sessions: { $addToSet: '$sessionKey' },
          },
        },
        { $project: { views: { $size: '$sessions' } } },
      ]),
      StoreAnalyticsEventModel.aggregate([
        { $match: { storeId: store._id, type: 'store_view', createdAt: { $gte: since } } },
        { $group: { _id: '$channel', sessions: { $addToSet: '$sessionKey' } } },
        { $project: { visits: { $size: '$sessions' } } },
      ]),
      StoreOrderModel.aggregate([
        {
          $match: {
            storeId: store._id,
            'payment.status': 'paid',
            createdAt: { $gte: since },
          },
        },
        {
          $group: {
            _id: '$shareChannel',
            orders: { $sum: 1 },
            revenueKobo: { $sum: '$amounts.merchandiseKobo' },
          },
        },
      ]),
    ]);

    const orders = orderRows[0] ?? {};
    const viewsByProduct = new Map(
      (eventProductViews ?? []).map((row) => [String(row._id), Number(row.views) || 0]),
    );
    const topProducts = (productRows ?? []).map((row) => ({
      id: String(row._id),
      name: row.product?.name ?? 'Product',
      image: row.product?.image ?? '',
      units: Number(row.units) || 0,
      revenue: round((Number(row.revenueKobo) || 0) / 100),
      views: viewsByProduct.get(String(row._id)) ?? 0,
    }));
    const lead = leadSummary[0] ?? {};
    const paidOrders = Number(orders.orders) || 0;
    const visits = Number(storeViews[0]?.count) || 0;
    const channelMap = new Map();
    for (const row of eventChannels ?? []) {
      const key = String(row._id ?? '').trim() || 'direct';
      channelMap.set(key, {
        channel: key,
        visits: Number(row.visits) || 0,
        orders: 0,
        revenue: 0,
      });
    }
    for (const row of orderChannels ?? []) {
      const key = String(row._id ?? '').trim() || 'direct';
      const current = channelMap.get(key) ?? { channel: key, visits: 0, orders: 0, revenue: 0 };
      channelMap.set(key, {
        ...current,
        orders: Number(row.orders) || 0,
        revenue: round((Number(row.revenueKobo) || 0) / 100),
      });
    }
    const channels = [...channelMap.values()]
      .sort((a, b) => b.orders - a.orders || b.visits - a.visits)
      .slice(0, 6);

    return {
      days: windowDays,
      store: {
        slug: store.slug,
        name: store.name,
        status: store.status,
      },
      visits,
      productViews: Number(productViews[0]?.count) || 0,
      addToCart: Number(addToCart[0]?.count) || 0,
      paidOrders,
      grossSales: round((Number(orders.merchandiseKobo) || 0) / 100),
      earnings: round((Number(orders.earningsKobo) || 0) / 100),
      deliveryFees: round((Number(orders.deliveryKobo) || 0) / 100),
      conversion: rate(paidOrders, visits),
      repeatRate: rate(Number(lead.repeat) || 0, Number(lead.buyers) || 0),
      repeatCustomers: Number(lead.repeat) || 0,
      customers: Number(lead.buyers) || 0,
      recoveredCustomers: Number(lead.recovered) || 0,
      averageOrder: paidOrders > 0
        ? round(((Number(orders.merchandiseKobo) || 0) / 100) / paidOrders)
        : 0,
      tasks: {
        pendingFulfilment: Number(pendingFulfilment) || 0,
        lowStock: Number(lowStock) || 0,
        abandonedCheckouts: Number(abandoned) || 0,
      },
      topProducts,
      channels,
      currency: 'NGN',
    };
  }

  /** Per-listing views and paid revenue for the partner product table. */
  async productMetrics(partnerId) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    const store = await StoreModel.findOne({ partnerId }).select('_id').lean();
    if (!store) return new Map();
    const since = new Date(Date.now() - 90 * 86400000);
    const [viewRows, revenueRows] = await Promise.all([
      StoreAnalyticsEventModel.aggregate([
        { $match: { storeId: store._id, type: 'product_view', createdAt: { $gte: since } } },
        { $group: { _id: { product: '$productId', session: '$sessionKey' } } },
        { $group: { _id: '$_id.product', views: { $sum: 1 } } },
      ]),
      StoreOrderModel.aggregate([
        { $match: { storeId: store._id, 'payment.status': 'paid', createdAt: { $gte: since } } },
        { $unwind: '$items' },
        {
          $group: {
            _id: '$items.storeProductId',
            revenueKobo: { $sum: '$items.lineTotalKobo' },
            paidUnits: { $sum: '$items.quantity' },
          },
        },
      ]),
    ]);
    const map = new Map();
    for (const row of viewRows ?? []) {
      map.set(String(row._id), { views: Number(row.views) || 0, revenue: 0, paidUnits: 0 });
    }
    for (const row of revenueRows ?? []) {
      const current = map.get(String(row._id)) ?? { views: 0, revenue: 0, paidUnits: 0 };
      map.set(String(row._id), {
        ...current,
        revenue: round((Number(row.revenueKobo) || 0) / 100),
        paidUnits: Number(row.paidUnits) || 0,
      });
    }
    return map;
  }
}
