import { ProductModel, CartModel} from '../models/product.model.js';
import { randomUUID } from 'node:crypto';
import { sendEmail } from "../../../services/emailService.js";
import {TransactionModel} from '../../transaction/models/transaction.model.js';
import { PartnersModel } from '../../partner/models/partner.model.js';
import { NotifyUseCase } from '../../../modules/notifications/application/NotificationsCenter.usecases.js';
import { MongoStoredNotificationStore } from '../../../modules/notifications/infrastructure/StoredNotifications.mongo.repository.js';
import { recordAudit } from '../../../modules/audit/index.js';
import { MongoCompensationRepository } from '../../../modules/compensation/infrastructure/Compensation.mongo.repository.js';
import {
  AccrueProductCommissionsUseCase,
  ReleaseProductCommissionsUseCase,
  VoidProductCommissionsUseCase,
} from '../../../modules/compensation/application/ProductCommission.usecases.js';
import { summarizeProductMargins } from '../../../modules/compensation/domain/ProductCommission.js';
import { runInTransaction } from '../../../modules/identity-access/infrastructure/Auth.models.js';
import { debitPartnerWallet } from '../../../modules/billing/application/Deposit.usecases.js';
import { AppError } from '../../../shared/domain/AppError.js';
import mongoose from 'mongoose';
import { SearchMissModel } from '../../../modules/search/infrastructure/SearchMiss.mongo.model.js';
import { cleanShipping } from '../domain/Shipping.js';
import { canBuyResale, cartSaleMode, resalePrices } from '../domain/Resale.js';
import { aggregateStockRequirements, isStockTracked } from '../domain/Stock.js';
import { computeSupplierProductPricing } from '../domain/SupplierProductPricing.js';
import { partnerCapabilities } from '../../../modules/identity-access/domain/PartnerCapabilities.js';
import {
  computeProductPricing,
  normalizePricingMode,
  validatePublishPricing,
} from '../domain/ProductPricing.js';
import { buildImageStore } from '../../../modules/settings/infrastructure/CloudinaryClient.js';
import { env } from '../../../shared/config/env.js';
import { StoreProductModel, StoreInventoryModel } from '../../../modules/stores/infrastructure/Store.models.js';
import { refreshStoreInStock } from '../../../modules/stores/infrastructure/StoreInventoryFlags.js';

const productCommissionPlan = () => (
  process.env.PRODUCT_COMMISSION_PLAN === 'legacy' ? 'legacy' : 'growth'
);

const productOrderNumber = () => (
  `PRD-${Date.now().toString(36).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`
);

const productCommissionRepo = () => new MongoCompensationRepository();

// Admin queue: every order by status, oldest first (money already debited).
export const listOrdersForAdmin = async (req, res) => {
  try {
    const status = req.query.status ?? 'Pending';
    if (!['Pending', 'Fulfilled', 'Cancelled'].includes(status) && status !== 'All') {
      return res.status(400).json({ message: 'Invalid status filter', success: false });
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const filter = status === 'All' ? {} : { orderStatus: status };
    const [rows, total] = await Promise.all([
      CartModel.find(filter)
        .populate('products.product', 'name price')
        .sort({ createdAt: 1 }).skip(skip).limit(limit).lean(),
      CartModel.countDocuments(filter),
    ]);
    const ownerIds = [...new Set(rows.map((r) => String(r.partner)).filter(Boolean))];
    const owners = ownerIds.length > 0
      ? await PartnersModel.find({ _id: { $in: ownerIds } }).select('username name surname phone').lean().catch(() => [])
      : [];
    const labels = Object.fromEntries((owners ?? []).map((o) => [String(o._id), {
      username: o.username,
      name: [o.name, o.surname].filter(Boolean).join(' ') || o.username,
      phone: o.phone ?? null,
    }]));
    res.status(200).json({
      message: 'Orders retrieved successfully!',
      data: rows.map((r) => ({ ...r, owner: labels[String(r.partner)] ?? null })),
      meta: { total, limit, skip },
      success: true,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving orders', error: error.message, success: false });
  }
};

/** Best-effort owner notice — never fails the decision. */
const notifyBuyer = async (ownerId, { title, body, orderId, status }) => {
  try {
    const stored = new MongoStoredNotificationStore();
    await new NotifyUseCase({ stored }).execute({
      recipientId: String(ownerId),
      category: 'commission',
      priority: 'medium',
      title,
      body,
      icon: 'shopping_bag',
      link: '/dashboard/products/order-history',
      key: `order:${orderId}:${status}`,
    }).catch(() => null);
  } catch { /* notifications never fail admin actions */ }
};

// Admin decision: Pending→Fulfilled (ship it) or →Cancelled (full refund —
export const decideOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body ?? {};
    if (!['Fulfilled', 'Cancelled'].includes(status)) {
      return res.status(400).json({ message: 'Invalid status', success: false });
    }

    const existing = await CartModel.findById(id).select('orderStatus').lean();
    if (!existing) {
      return res.status(404).json({ message: 'Order not found', success: false });
    }
    if ((existing.orderStatus ?? 'Pending') !== 'Pending') {
      return res.status(409).json({ message: `Cannot decide a ${existing.orderStatus} order`, success: false });
    }

    const now = new Date();
    const updated = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const claimed = await CartModel.findOneAndUpdate(
        {
          _id: id,
          $or: [
            { orderStatus: 'Pending' },
            { orderStatus: { $exists: false } },
            { orderStatus: null },
          ],
        },
        {
          $set: {
            orderStatus: status,
            decidedAt: now,
            ...(status === 'Fulfilled' ? { fulfilledAt: now } : { cancelledAt: now }),
          },
        },
        { new: true, ...opts },
      ).lean();
      if (!claimed) {
        throw new AppError('Order was already decided', 409, 'ORDER_ALREADY_DECIDED');
      }

      if (status === 'Cancelled') {
        if (Number(claimed.totalCost) > 0) {
          const originalQ = TransactionModel.findOne({
            partnerId: claimed.partner,
            reference: claimed.orderNumber,
            paymentMethod: 'Product Purchase',
          }).select('bonusAmount');
          if (session) originalQ.session(session);
          const original = await originalQ.lean();
          const bonusRefund = Math.min(
            Number(claimed.totalCost),
            Math.max(0, Number(original?.bonusAmount ?? 0)),
          );
          const owner = await PartnersModel.findByIdAndUpdate(
            claimed.partner,
            { $inc: { balance: Number(claimed.totalCost), bonusBalance: bonusRefund } },
            { new: true, ...opts },
          ).lean();
          if (!owner) {
            throw new AppError('Order buyer not found', 404, 'NOT_FOUND');
          }
          await TransactionModel.create(
            [{
              partnerId: claimed.partner,
              amount: Number(claimed.totalCost),
              bonusAmount: bonusRefund,
              balanceBefore: Number(owner.balance ?? 0) - Number(claimed.totalCost),
              balanceAfter: owner.balance ?? null,
              status: 'Completed',
              paymentMethod: 'Order Refund',
              transactionType: 'Credit',
              reference: `REF-${claimed.orderNumber || String(claimed._id).slice(-6)}-${Date.now().toString(36)}`,
              date: now,
            }],
            opts,
          );
        }

        if (!claimed.stockRestored) {
          for (const item of claimed.products ?? []) {
            if (!item.stockTracked) continue;
            const quantity = Number(item.quantity) || 0;
            if (quantity <= 0) continue;
            await ProductModel.updateOne(
              { _id: item.product, stock: { $type: 'number' } },
              { $inc: { stock: quantity } },
              opts,
            );
          }
          await CartModel.updateOne(
            { _id: claimed._id },
            { $set: { stockRestored: true, stockRestoredAt: now } },
            opts,
          );
          claimed.stockRestored = true;
          claimed.stockRestoredAt = now;
        }
      }

      if (claimed.supplierType === 'partner' && claimed.supplierId) {
        if (status === 'Fulfilled' && claimed.escrow?.status === 'held') {
          const supplierAmount = Math.max(Number(claimed.supplierAmount) || 0, 0);
          if (supplierAmount > 0) {
            const supplier = await PartnersModel.findByIdAndUpdate(
              claimed.supplierId,
              { $inc: { balance: supplierAmount } },
              { new: true, ...opts },
            ).lean();
            if (!supplier) {
              throw new AppError('Product supplier not found', 404, 'NOT_FOUND');
            }
            await TransactionModel.create(
              [{
                partnerId: claimed.supplierId,
                amount: supplierAmount,
                balanceBefore: Number(supplier.balance ?? 0) - supplierAmount,
                balanceAfter: supplier.balance ?? null,
                status: 'Completed',
                paymentMethod: 'Supplier Payout',
                transactionType: 'Credit',
                reference: `SUP-${claimed.orderNumber || String(claimed._id)}`,
                date: now,
                decisionNote: 'Partner product escrow released after fulfilment',
              }],
              opts,
            );
          }
          await CartModel.updateOne(
            { _id: claimed._id },
            {
              $set: {
                'escrow.status': 'released',
                'escrow.releasedAt': now,
                'escrow.note': 'Supplier paid after fulfilment',
              },
            },
            opts,
          );
        } else if (status === 'Cancelled' && claimed.escrow?.status === 'held') {
          await CartModel.updateOne(
            { _id: claimed._id },
            {
              $set: {
                'escrow.status': 'refunded',
                'escrow.refundedAt': now,
                'escrow.note': 'Buyer refunded; supplier escrow cancelled',
              },
            },
            opts,
          );
        }
      }

      return claimed;
    });

    // Product commissions: growth carts accrue on the product margin and
    // release only after fulfilment. Legacy carts keep their old flow.
    let commission = null;
    if (updated.commissionPlan === 'growth') {
      const repo = productCommissionRepo();
      try {
        if (status === 'Fulfilled') {
          await new AccrueProductCommissionsUseCase({ repo }).execute(updated._id);
          commission = await new ReleaseProductCommissionsUseCase({ repo })
            .execute(updated._id, req.auth?.partnerId);
        } else {
          commission = await new VoidProductCommissionsUseCase({ repo })
            .execute(updated._id, req.auth?.partnerId, 'Product order cancelled');
        }
      } catch (commissionError) {
        console.error('Product commission update failed:', commissionError?.message ?? commissionError);
        commission = { error: true };
      }
    }

    await notifyBuyer(updated.partner, {
      title: status === 'Fulfilled' ? 'Your order is on its way' : 'Your order was cancelled',
      body: status === 'Fulfilled'
        ? `Order worth ₦${Number(updated.totalCost).toLocaleString()} has been fulfilled.`
        : `Your order was cancelled and ₦${Number(updated.totalCost).toLocaleString()} was refunded in full.`,
      orderId: String(updated._id),
      status,
    });

    res.status(200).json({ message: `Order marked as ${status.toLowerCase()}!`, data: updated, commission, success: true });
    void recordAudit({
      actorId: req.auth?.partnerId, action: 'order.decide',
      targetType: 'order', targetId: String(updated._id),
      detail: {
        status,
        amount: Number(updated.totalCost) ?? null,
        owner: String(updated.partner),
        stockRestored: !!updated.stockRestored,
        commission: commission ? { released: commission.released ?? 0, voided: commission.voided ?? 0, error: !!commission.error } : null,
      },
    });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
        success: false,
      });
    }
    res.status(500).json({ message: 'Error deciding order', error: error.message, success: false });
  }
};

const cleanText = (value, max) => String(value ?? '').trim().slice(0, max);
const escapeRegex = (value) => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const cleanNumber = (value, label, { min = 0, allowNull = false } = {}) => {
  if (allowNull && (value === null || value === '')) return null;
  const number = Number(value);
  if (!Number.isFinite(number) || number < min) {
    throw new Error(`${label} must be ${min} or more`);
  }
  return Math.round(number * 100) / 100;
};

const cleanStringList = (value, { maxItems = 8, maxLength = 300 } = {}) => {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => cleanText(item, maxLength))
    .filter(Boolean)
    .slice(0, maxItems);
};

const cleanRate = (value, label, fallback = 0) => {
  if (value === undefined || value === null || value === '') return fallback;
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0 || number > 1) {
    throw new Error(`${label} must be between 0 and 1`);
  }
  return Math.round(number * 10000) / 10000;
};

const safeMediaUrl = (value, label) => {
  const url = cleanText(value, 1000);
  if (!url) throw new Error(`${label} is required`);
  if (!/^(https?:\/\/|\/)/i.test(url)) {
    throw new Error(`${label} must be an http(s) URL or a path starting with /`);
  }
  return url;
};

const cleanMediaList = (value) => {
  if (!Array.isArray(value)) throw new Error('Media must be a list');
  if (value.length > 5) throw new Error('A product can have at most 5 media items');
  return value.map((item, index) => {
    const raw = typeof item === 'string' ? { type: 'image', url: item } : (item ?? {});
    const type = raw.type === 'video' ? 'video' : 'image';
    const url = safeMediaUrl(raw.url, 'Media URL');
    const thumbnailUrl = raw.thumbnailUrl ? safeMediaUrl(raw.thumbnailUrl, 'Media thumbnail') : '';
    return {
      type,
      url,
      thumbnailUrl: thumbnailUrl || (type === 'video' ? '' : url),
      publicId: raw.publicId ? cleanText(raw.publicId, 300) : null,
      width: raw.width === null || raw.width === undefined ? null : cleanNumber(raw.width, 'Media width'),
      height: raw.height === null || raw.height === undefined ? null : cleanNumber(raw.height, 'Media height'),
      duration: raw.duration === null || raw.duration === undefined ? null : cleanNumber(raw.duration, 'Media duration'),
      order: index,
    };
  });
};

const cleanCostBreakdown = (value) => {
  if (!value || typeof value !== 'object') return null;
  const field = (key, label) => cleanNumber(value[key] ?? 0, label);
  const manufacturing = field('manufacturing', 'Manufacturing cost');
  const packaging = field('packaging', 'Packaging cost');
  const inboundFreight = field('inboundFreight', 'Inbound freight');
  const duties = field('duties', 'Duties and tariffs');
  const other = field('other', 'Other landed cost');
  const lastMileShipping = field('lastMileShipping', 'Last-mile delivery');
  const handling = field('handling', 'Handling and fulfilment');
  const acquisitionAllowance = field('acquisitionAllowance', 'Acquisition allowance');
  const paymentFeeRate = Math.max(cleanRate(value.paymentFeeRate, 'Payment fee rate', 0.015), 0.015);
  const refundReserveRate = Math.max(cleanRate(value.refundReserveRate, 'Refund reserve rate', 0.03), 0.03);
  const rankReserveRate = Math.max(cleanRate(value.rankReserveRate, 'Rank reserve rate', 0.015), 0.015);
  return {
    manufacturing,
    packaging,
    inboundFreight,
    duties,
    other,
    lastMileShipping,
    handling,
    acquisitionAllowance,
    paymentFeeRate,
    refundReserveRate,
    rankReserveRate,
    notes: cleanText(value.notes, 1000),
    landedCost: Math.round((manufacturing + packaging + inboundFreight + duties + other) * 100) / 100,
    totalCostPerUnit: Math.round((
      manufacturing
      + packaging
      + inboundFreight
      + duties
      + other
      + lastMileShipping
      + handling
      + acquisitionAllowance
    ) * 100) / 100,
  };
};

const mediaToLegacyFields = (media = []) => {
  const images = media.filter((item) => item.type === 'image').map((item) => item.url);
  const first = media[0];
  const cover = first
    ? (first.type === 'video' ? (first.thumbnailUrl || '') : first.url)
    : '';
  return {
    img: cover || images[0] || '',
    gallery: images,
  };
};

const pricingOverrides = (body = {}) => {
  const out = {};
  if (body.targetPlatformContributionPct !== undefined) {
    out.targetPlatformContributionPct = cleanRate(body.targetPlatformContributionPct, 'Target platform contribution');
  }
  if (body.targetPartnerMarginPct !== undefined) {
    out.targetPartnerMarginPct = cleanRate(body.targetPartnerMarginPct, 'Target partner margin');
  }
  return out;
};

const buildPricingSnapshot = (fields = {}) => computeProductPricing({
  mode: fields.pricingMode,
  price: fields.price,
  partnerPrice: fields.partnerPrice,
  retailPrice: fields.retailPrice,
  commissionable: fields.commissionable,
  mentorBonus: fields.mentorBonus,
  costBreakdown: fields.costBreakdown,
  policy: {
    ...pricingOverrides(fields),
    ...(fields.costBreakdown?.paymentFeeRate !== undefined ? { paymentFeeRate: fields.costBreakdown.paymentFeeRate } : {}),
    ...(fields.costBreakdown?.refundReserveRate !== undefined ? { refundReserveRate: fields.costBreakdown.refundReserveRate } : {}),
    ...(fields.costBreakdown?.rankReserveRate !== undefined ? { rankReserveRate: fields.costBreakdown.rankReserveRate } : {}),
  },
});

const mediaForProduct = (product = {}) => {
  if (Array.isArray(product.media) && product.media.length > 0) return product.media;
  const legacy = [product.img, ...(product.gallery ?? [])].map((url) => cleanText(url, 1000)).filter(Boolean);
  return [...new Set(legacy)].slice(0, 5).map((url, index) => ({
    type: 'image',
    url,
    publicId: null,
    thumbnailUrl: url,
    width: null,
    height: null,
    duration: null,
    order: index,
  }));
};

const PUBLIC_HIDDEN_FIELDS = [
  'cogs',
  'shippingCost',
  'partnerPrice',
  'retailPrice',
  'commissionable',
  'costBreakdown',
  'pricing',
  'mentorBonus',
  'supplierNetPrice',
  'platformMargin',
  'platformMarginRate',
  'supplierPricing',
];

/** Admin-owned rows predate approvalStatus, so treat a missing value as approved. */
const approvedProductMatch = {
  $or: [
    { approvalStatus: 'approved' },
    { approvalStatus: { $exists: false } },
  ],
};

const toPublicProduct = (product, { includeResale = false } = {}) => {
  if (!product) return product;
  const media = Array.isArray(product.media)
    ? product.media.map(({ publicId, ...item }) => item)
    : [];
  const result = {
    ...product,
    media,
    resaleEnabled: product.pricingMode !== 'direct' && Number(product.partnerPrice) > 0,
    supplier: product.supplierType === 'partner'
      ? {
        id: String(product.supplierId ?? ''),
        name: product.supplierName ?? 'MarketSpase partner',
        type: 'partner',
        fulfilmentMode: product.fulfilmentMode ?? 'supplier_drop_ship',
      }
      : { id: null, name: 'MarketSpase', type: 'platform', fulfilmentMode: 'platform' },
    location: product.location ?? null,
    deliveryStates: Array.isArray(product.deliveryStates) ? product.deliveryStates : [],
    suggestedRetailPrice: product.supplierType === 'partner'
      ? Number(product.retailPrice) || 0
      : undefined,
  };
  for (const field of PUBLIC_HIDDEN_FIELDS) {
    if (includeResale && (field === 'partnerPrice' || field === 'retailPrice')) continue;
    delete result[field];
  }
  return result;
};

const normalizedPlace = (value) => String(value ?? '').trim().toLowerCase();

/** Rank nearby suppliers first; far products stay visible but lower. */
const proximityScore = (product, buyer = {}) => {
  const location = product?.location ?? {};
  const buyerState = normalizedPlace(buyer.state);
  const buyerCity = normalizedPlace(buyer.city);
  const buyerArea = normalizedPlace(buyer.area);
  const productState = normalizedPlace(location.state);
  const productCity = normalizedPlace(location.city);
  const productArea = normalizedPlace(location.area);
  if (buyerState && Array.isArray(product?.deliveryStates) && product.deliveryStates.length > 0) {
    const delivers = product.deliveryStates.some((state) => normalizedPlace(state) === buyerState);
    if (!delivers) return -1;
  }
  if (buyerArea && productArea && buyerArea === productArea) return 4;
  if (buyerCity && productCity && buyerCity === productCity) return 3;
  if (buyerState && productState && buyerState === productState) return 2;
  if (buyerState && productState) return 0;
  return 1;
};

const sortProductsByProximity = (products, buyer = {}) => (
  [...products].sort((a, b) => (
    proximityScore(b, buyer) - proximityScore(a, buyer)
    || (Number(b.featured) || 0) - (Number(a.featured) || 0)
    || (Number(a.sortOrder) || 0) - (Number(b.sortOrder) || 0)
    || new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime()
  ))
);

const cleanLocation = (value) => {
  if (!value || typeof value !== 'object') return null;
  const location = {
    country: cleanText(value.country, 80) || 'Nigeria',
    state: cleanText(value.state, 120),
    city: cleanText(value.city, 120),
    area: cleanText(value.area, 120),
    lat: value.lat === null || value.lat === undefined || value.lat === '' ? null : Number(value.lat),
    lng: value.lng === null || value.lng === undefined || value.lng === '' ? null : Number(value.lng),
  };
  if (!location.state || !location.city) return null;
  if (location.lat !== null && !Number.isFinite(location.lat)) location.lat = null;
  if (location.lng !== null && !Number.isFinite(location.lng)) location.lng = null;
  return location;
};

const cleanDeliveryStates = (value) => {
  if (!Array.isArray(value)) return [];
  return [...new Set(value
    .map((state) => cleanText(state, 120))
    .filter(Boolean))]
    .slice(0, 37);
};

const partnerCanSell = (partner) => {
  const caps = partnerCapabilities(partner);
  return caps.activated && caps.kycVerified && !caps.suspended;
};

const supplierPricingFields = (body, existing = {}) => {
  const supplierNetPrice = body.supplierNetPrice !== undefined
    ? cleanNumber(body.supplierNetPrice, 'Your price')
    : Number(existing.supplierNetPrice) || 0;
  const retailPrice = body.retailPrice !== undefined
    ? cleanNumber(body.retailPrice, 'Selling price')
    : Number(existing.retailPrice) || 0;
  const platformMarginRate = body.platformMarginRate !== undefined
    ? cleanRate(body.platformMarginRate, 'Platform margin')
    : existing.platformMarginRate;
  const commissionable = body.commissionable !== undefined
    ? Boolean(body.commissionable)
    : existing.commissionable !== false;
  return computeSupplierProductPricing({
    supplierNetPrice,
    retailPrice,
    commissionable,
    platformMarginRate,
  });
};

const cleanProductFields = (body = {}) => {
  const out = {};
  if (body.name !== undefined) {
    const name = cleanText(body.name, 200);
    if (!name) throw new Error('Product name is required');
    out.name = name;
  }
  if (body.price !== undefined) {
    out.price = cleanNumber(body.price, 'Product price');
  }
  if (body.sku !== undefined) out.sku = cleanText(body.sku, 64);
  if (body.desc !== undefined) out.desc = String(body.desc).slice(0, 8000);
  if (body.img !== undefined) out.img = cleanText(body.img, 500);
  if (body.gallery !== undefined) out.gallery = cleanStringList(body.gallery, { maxItems: 8, maxLength: 500 });
  if (body.category !== undefined) out.category = cleanText(body.category, 80) || 'Essentials';
  if (body.shortDesc !== undefined) out.shortDesc = cleanText(body.shortDesc, 240);
  if (body.benefits !== undefined) out.benefits = cleanStringList(body.benefits, { maxItems: 8, maxLength: 200 });
  if (body.howToUse !== undefined) out.howToUse = cleanText(body.howToUse, 1200);
  if (body.deliveryNote !== undefined) out.deliveryNote = cleanText(body.deliveryNote, 1200);
  if (body.cogs !== undefined) out.cogs = cleanNumber(body.cogs, 'Cost price');
  if (body.shippingCost !== undefined) out.shippingCost = cleanNumber(body.shippingCost, 'Shipping cost');
  if (body.partnerPrice !== undefined) out.partnerPrice = cleanNumber(body.partnerPrice, 'Partner price');
  if (body.retailPrice !== undefined) out.retailPrice = cleanNumber(body.retailPrice, 'Retail price');
  if (body.stock !== undefined) {
    out.stock = body.stock === null ? null : cleanNumber(body.stock, 'Stock');
  }
  if (body.status !== undefined) {
    if (!['draft', 'active', 'inactive', 'archived'].includes(body.status)) {
      throw new Error('Product status must be draft, active, inactive or archived');
    }
    out.status = body.status;
  }
  if (body.commissionable !== undefined) out.commissionable = Boolean(body.commissionable);
  if (body.pricingMode !== undefined) out.pricingMode = normalizePricingMode(body.pricingMode);
  if (body.mentorBonus !== undefined) out.mentorBonus = cleanNumber(body.mentorBonus, 'Mentor bonus');
  if (body.targetPlatformContributionPct !== undefined) {
    out.targetPlatformContributionPct = cleanRate(body.targetPlatformContributionPct, 'Target platform contribution');
  }
  if (body.targetPartnerMarginPct !== undefined) {
    out.targetPartnerMarginPct = cleanRate(body.targetPartnerMarginPct, 'Target partner margin');
  }
  if (body.costBreakdown !== undefined) {
    const breakdown = cleanCostBreakdown(body.costBreakdown);
    if (breakdown) {
      out.costBreakdown = breakdown;
      out.cogs = breakdown.landedCost;
      out.shippingCost = breakdown.lastMileShipping;
    }
  }
  if (body.media !== undefined) {
    const media = cleanMediaList(body.media);
    out.media = media;
    Object.assign(out, mediaToLegacyFields(media));
  } else if (body.img !== undefined || body.gallery !== undefined) {
    // Legacy URL-only editors still work: convert their images into media so
    // the new galleries and the old fields stay coherent.
    const legacyImages = [body.img, ...(body.gallery ?? [])]
      .map((url) => cleanText(url, 1000))
      .filter(Boolean)
      .slice(0, 5);
    if (legacyImages.length > 0) {
      const media = legacyImages.map((url, index) => ({
        type: 'image',
        url,
        thumbnailUrl: url,
        publicId: null,
        width: null,
        height: null,
        duration: null,
        order: index,
      }));
      out.media = media;
      Object.assign(out, mediaToLegacyFields(media));
    }
  }
  if (body.featured !== undefined) out.featured = Boolean(body.featured);
  if (body.sortOrder !== undefined) {
    const order = Number(body.sortOrder);
    if (!Number.isFinite(order)) throw new Error('Sort order must be a number');
    out.sortOrder = Math.round(order);
  }
  if (body.publish !== undefined) out.publish = Boolean(body.publish);
  return out;
};

const generateProductSku = (category = 'PRD') => {
  const prefix = String(category || 'PRD').replace(/[^a-z0-9]/gi, '').slice(0, 3).toUpperCase() || 'PRD';
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  const random = Math.random().toString(36).slice(2, 5).toUpperCase();
  return `MS-${prefix}-${stamp}${random}`;
};

/** Partner-facing product fields. Platform pricing is always computed server-side. */
const cleanPartnerProductFields = (body = {}) => {
  const out = {};
  if (body.name !== undefined) {
    const name = cleanText(body.name, 200);
    if (!name) throw new Error('Product name is required');
    out.name = name;
  }
  if (body.sku !== undefined) out.sku = cleanText(body.sku, 64);
  if (body.category !== undefined) out.category = cleanText(body.category, 80) || 'Essentials';
  if (body.shortDesc !== undefined) out.shortDesc = cleanText(body.shortDesc, 240);
  if (body.desc !== undefined) out.desc = String(body.desc).slice(0, 8000);
  if (body.benefits !== undefined) out.benefits = cleanStringList(body.benefits, { maxItems: 8, maxLength: 200 });
  if (body.howToUse !== undefined) out.howToUse = cleanText(body.howToUse, 1200);
  if (body.deliveryNote !== undefined) out.deliveryNote = cleanText(body.deliveryNote, 1200);
  if (body.stock !== undefined) out.stock = cleanNumber(body.stock, 'Stock');
  if (body.supplierNetPrice !== undefined) {
    out.supplierNetPrice = cleanNumber(body.supplierNetPrice, 'Your price');
  }
  if (body.retailPrice !== undefined) {
    out.retailPrice = cleanNumber(body.retailPrice, 'Selling price');
  }
  if (body.location !== undefined) {
    const location = cleanLocation(body.location);
    if (!location) throw new Error('Add your state and city so nearby partners can find the product.');
    out.location = location;
  }
  if (body.deliveryStates !== undefined) {
    out.deliveryStates = cleanDeliveryStates(body.deliveryStates);
  }
  if (body.media !== undefined) {
    const media = cleanMediaList(body.media);
    out.media = media;
    Object.assign(out, mediaToLegacyFields(media));
  } else if (body.img !== undefined || body.gallery !== undefined) {
    const legacyImages = [body.img, ...(body.gallery ?? [])]
      .map((url) => cleanText(url, 1000))
      .filter(Boolean)
      .slice(0, 5);
    if (legacyImages.length > 0) {
      const media = legacyImages.map((url, index) => ({
        type: 'image',
        url,
        thumbnailUrl: url,
        publicId: null,
        width: null,
        height: null,
        duration: null,
        order: index,
      }));
      out.media = media;
      Object.assign(out, mediaToLegacyFields(media));
    }
  }
  return out;
};

const applySupplierPricing = (fields = {}, existing = {}) => {
  const pricing = supplierPricingFields(fields, existing);
  const gross = pricing.grossWholesalePrice;
  return {
    ...fields,
    price: gross,
    partnerPrice: gross,
    cogs: pricing.supplierNetPrice,
    retailPrice: pricing.retailPrice,
    platformMargin: pricing.platformMargin,
    platformMarginRate: pricing.platformMarginRate,
    commissionable: pricing.commissionable,
    pricingMode: 'both',
    pricing: {
      mode: 'both',
      sellingPrice: gross,
      landedCost: pricing.supplierNetPrice,
      totalCostPerUnit: pricing.supplierNetPrice,
      paymentFee: pricing.paymentFee,
      commissionBase: pricing.platformMargin,
      commission: pricing.commission,
      refundReserve: pricing.refundReserve,
      rankReserve: pricing.rankReserve,
      platformContribution: pricing.platformContribution,
      platformContributionPct: pricing.platformContributionPct,
      minimumRetailPrice: pricing.minimumRetailPrice,
      recommendedRetailPrice: pricing.recommendedRetailPrice,
      partnerMargin: pricing.resellerMargin,
      partnerMarginPct: pricing.resellerMarginPct,
      partnerMarginPercent: pricing.resellerMarginPct * 100,
      storeServiceFee: pricing.storeServiceFee,
      status: pricing.status,
      canPublish: pricing.canPublish,
      reasons: pricing.reasons,
      warnings: pricing.warnings,
      computedAt: new Date(),
    },
    supplierPricing: pricing,
  };
};

/**
 * Admin product catalog (role-gated at the route). Whitelisted fields
 * only; updates never duplicate the row.
 */
const persistedFields = (fields = {}) => {
  const {
    publish,
    targetPlatformContributionPct,
    targetPartnerMarginPct,
    ...rest
  } = fields;
  return rest;
};

const pricingInputFor = (fields = {}, existing = {}) => ({
  pricingMode: fields.pricingMode ?? existing.pricingMode ?? 'resale',
  price: fields.price ?? existing.price ?? 0,
  partnerPrice: fields.partnerPrice ?? existing.partnerPrice ?? 0,
  retailPrice: fields.retailPrice ?? existing.retailPrice ?? 0,
  commissionable: fields.commissionable ?? existing.commissionable ?? false,
  mentorBonus: fields.mentorBonus ?? existing.mentorBonus ?? 0,
  costBreakdown: fields.costBreakdown ?? existing.costBreakdown ?? null,
  targetPlatformContributionPct: fields.targetPlatformContributionPct
    ?? existing.pricing?.targetPlatformContributionPct,
  targetPartnerMarginPct: fields.targetPartnerMarginPct
    ?? existing.pricing?.targetPartnerMarginPct,
});

const pricingForProduct = (fields = {}, existing = {}) => {
  const input = pricingInputFor(fields, existing);
  if (!input.costBreakdown) return null;
  return {
    ...buildPricingSnapshot(input),
    mode: normalizePricingMode(input.pricingMode),
    computedAt: new Date(),
  };
};

const mediaCountFor = (fields = {}, existing = {}) => {
  if (fields.media !== undefined) return Array.isArray(fields.media) ? fields.media.length : 0;
  if (Array.isArray(existing.media) && existing.media.length > 0) return existing.media.length;
  return mediaForProduct(existing).length;
};

const assertPublishable = (fields = {}, existing = {}, { requireCosts = true } = {}) => {
  const reasons = [];
  if (mediaCountFor(fields, existing) < 1) {
    reasons.push('Add at least one image or video before publishing.');
  }
  if (mediaCountFor(fields, existing) > 5) {
    reasons.push('A product can have at most 5 images or videos.');
  }
  const pricing = fields.pricing ?? pricingForProduct(fields, existing);
  if (requireCosts && !(fields.costBreakdown ?? existing.costBreakdown)) {
    reasons.push('Complete the cost breakdown before publishing.');
  }
  if (!pricing) {
    reasons.push('Pricing has not been calculated. Add costs and set the selling price.');
  } else {
    const check = validatePublishPricing(pricing);
    if (!check.ok) reasons.push(...check.reasons);
  }
  if (reasons.length > 0) {
    throw new AppError(
      reasons[0],
      400,
      'PRODUCT_NOT_PUBLISHABLE',
      { reasons },
      'Adjust the product cost or price until the pricing check passes.',
    );
  }
};

/** Supplier order queue: partner products only, scoped to the signed-in supplier. */
export const listSupplierOrders = async (req, res) => {
  try {
    const status = req.query.status ?? 'Pending';
    if (!['Pending', 'Fulfilled', 'Cancelled'].includes(status) && status !== 'All') {
      return res.status(400).json({ message: 'Invalid status filter', success: false });
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const filter = {
      supplierType: 'partner',
      supplierId: req.auth.partnerId,
      ...(status === 'All' ? {} : { orderStatus: status }),
    };
    const [rows, total] = await Promise.all([
      CartModel.find(filter)
        .populate('products.product', 'name img')
        .sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      CartModel.countDocuments(filter),
    ]);
    res.status(200).json({
      message: 'Supplier orders retrieved successfully!',
      data: rows,
      meta: { total, limit, skip },
      success: true,
    });
  } catch (error) {
    res.status(500).json({ message: 'Error retrieving supplier orders', error: error.message, success: false });
  }
};

/** Supplier marks their order fulfilled with tracking; escrow and commissions release. */
export const supplierFulfilOrder = async (req, res) => {
  try {
    const { id } = req.params;
    const order = await CartModel.findOne({
      _id: id,
      supplierType: 'partner',
      supplierId: req.auth.partnerId,
    }).select('orderStatus').lean();
    if (!order) {
      return res.status(404).json({ message: 'Supplier order not found', success: false });
    }
    if ((order.orderStatus ?? 'Pending') !== 'Pending') {
      return res.status(409).json({ message: `Cannot fulfil a ${order.orderStatus} order`, success: false });
    }
    const courier = cleanText(req.body?.courier, 120);
    const trackingNumber = cleanText(req.body?.trackingNumber, 120);
    const trackingUrl = cleanText(req.body?.trackingUrl, 500);
    if (!courier || !trackingNumber) {
      return res.status(400).json({
        message: 'Add the courier and tracking number before fulfilling the order',
        success: false,
      });
    }
    await CartModel.updateOne(
      { _id: id, supplierId: req.auth.partnerId },
      {
        $set: {
          supplierFulfilment: {
            courier,
            trackingNumber,
            trackingUrl,
            note: cleanText(req.body?.note, 1000),
            shippedAt: new Date(),
          },
        },
      },
    );
    req.body = { status: 'Fulfilled' };
    return decideOrder(req, res);
  } catch (error) {
    res.status(500).json({ message: 'Error fulfilling supplier order', error: error.message, success: false });
  }
};

const supplierPartnerFor = async (req) => {
  const partner = await PartnersModel.findById(req.auth?.partnerId).lean();
  if (!partner) return { error: { status: 401, message: 'Sign in to continue' } };
  if (!partnerCanSell(partner)) {
    return {
      error: {
        status: 403,
        message: 'Only activated, verified partners can sell products. Complete activation and KYC first.',
      },
    };
  }
  return { partner };
};

export const listMyPartnerProducts = async (req, res) => {
  try {
    const { partner, error } = await supplierPartnerFor(req);
    if (error) return res.status(error.status).json({ message: error.message, success: false });
    const rows = await ProductModel.find({
      supplierType: 'partner',
      supplierId: partner._id,
    }).sort({ createdAt: -1 }).lean();
    return res.status(200).json({
      message: 'Your products retrieved successfully!',
      data: rows,
      success: true,
    });
  } catch (error) {
    return res.status(500).json({ message: 'Error retrieving your products', error: error.message, success: false });
  }
};

/** Supplier cockpit: products, stock, units sold, sales and escrow at a glance. */
const deleteProductAssetsAndListings = async (product) => {
  if (!product?._id) return { listings: 0, media: 0 };
  const listings = await StoreProductModel.find({ productId: product._id })
    .select('storeId')
    .lean();
  const storeIds = [...new Set(listings.map((listing) => String(listing.storeId)))];
  await StoreProductModel.deleteMany({ productId: product._id });
  await StoreInventoryModel.deleteMany({ productId: product._id });
  for (const storeId of storeIds) {
    await refreshStoreInStock(storeId).catch(() => null);
  }
  const media = mediaForProduct(product).filter((item) => item.publicId);
  if (media.length > 0) {
    const mediaStore = productMediaStore();
    await Promise.all(media.map((item) => (
      mediaStore.destroy(item.publicId, {
        resourceType: item.type === 'video' ? 'video' : 'image',
      }).catch(() => null)
    )));
  }
  return { listings: listings.length, media: media.length };
};

/** Supplier deletes their own product. Media and store listings are removed. */
export const deletePartnerProduct = async (req, res) => {
  try {
    const { partner, error } = await supplierPartnerFor(req);
    if (error) return res.status(error.status).json({ message: error.message, success: false });
    const product = await ProductModel.findOne({
      _id: req.params.id,
      supplierType: 'partner',
      supplierId: partner._id,
    }).lean();
    if (!product) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    const removed = await deleteProductAssetsAndListings(product);
    await ProductModel.deleteOne({ _id: product._id });
    void recordAudit({
      actorId: req.auth.partnerId,
      action: 'product.partner.delete',
      targetType: 'product',
      targetId: String(product._id),
      detail: { name: product.name, ...removed },
    });
    return res.status(200).json({
      message: 'Product deleted and media removed from storage',
      data: { id: String(product._id), ...removed },
      success: true,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || 'Error deleting product',
      success: false,
    });
  }
};

/** Admin deletes any catalog product. Media and partner listings are removed. */
export const deleteProduct = async (req, res) => {
  try {
    const product = await ProductModel.findById(req.params.id).lean();
    if (!product) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    const removed = await deleteProductAssetsAndListings(product);
    await ProductModel.deleteOne({ _id: product._id });
    void recordAudit({
      actorId: req.auth.partnerId,
      action: 'product.delete',
      targetType: 'product',
      targetId: String(product._id),
      detail: { name: product.name, supplierType: product.supplierType, ...removed },
    });
    return res.status(200).json({
      message: 'Product deleted and media removed from storage',
      data: { id: String(product._id), ...removed },
      success: true,
    });
  } catch (error) {
    return res.status(400).json({
      message: error.message || 'Error deleting product',
      success: false,
    });
  }
};

export const listPartnerProductManagement = async (req, res) => {
  try {
    const { partner, error } = await supplierPartnerFor(req);
    if (error) return res.status(error.status).json({ message: error.message, success: false });
    const products = await ProductModel.find({
      supplierType: 'partner',
      supplierId: partner._id,
    }).sort({ createdAt: -1 }).lean();
    const productIds = products.map((product) => product._id);
    const orders = productIds.length
      ? await CartModel.find({
        supplierType: 'partner',
        supplierId: partner._id,
        orderStatus: { $in: ['Pending', 'Fulfilled'] },
        'products.product': { $in: productIds },
      }).sort({ createdAt: -1 }).lean()
      : [];

    const stats = new Map();
    for (const product of products) {
      stats.set(String(product._id), {
        unitsSold: 0,
        grossSales: 0,
        supplierEarnings: 0,
        escrowHeld: 0,
        pendingOrders: 0,
        fulfilledOrders: 0,
        lastSaleAt: null,
      });
    }

    for (const order of orders) {
      const seen = new Set();
      for (const line of order.products ?? []) {
        if (line.supplierType !== 'partner') continue;
        const key = String(line.product);
        const row = stats.get(key);
        if (!row) continue;
        const quantity = Math.max(Number(line.quantity) || 0, 0);
        const amount = Math.max(Number(line.price) || 0, 0) * quantity;
        const supplierAmount = Math.max(Number(line.supplierNetPrice) || 0, 0) * quantity;
        row.unitsSold += quantity;
        row.grossSales += amount;
        if (order.orderStatus === 'Fulfilled') {
          row.supplierEarnings += supplierAmount;
        } else {
          row.escrowHeld += supplierAmount;
        }
        if (!row.lastSaleAt || new Date(order.createdAt) > new Date(row.lastSaleAt)) {
          row.lastSaleAt = order.createdAt;
        }
        if (!seen.has(key)) {
          if (order.orderStatus === 'Fulfilled') row.fulfilledOrders += 1;
          else row.pendingOrders += 1;
          seen.add(key);
        }
      }
    }

    const rows = products.map((product) => ({
      ...product,
      stats: stats.get(String(product._id)),
    }));
    const summary = rows.reduce((acc, product) => {
      acc.products += 1;
      acc.active += product.approvalStatus === 'approved' ? 1 : 0;
      acc.pendingApproval += ['draft', 'pending', 'rejected'].includes(product.approvalStatus) ? 1 : 0;
      acc.totalStock += Math.max(Number(product.stock) || 0, 0);
      acc.unitsSold += product.stats.unitsSold;
      acc.grossSales += product.stats.grossSales;
      acc.supplierEarnings += product.stats.supplierEarnings;
      acc.escrowHeld += product.stats.escrowHeld;
      return acc;
    }, {
      products: 0,
      active: 0,
      pendingApproval: 0,
      totalStock: 0,
      unitsSold: 0,
      grossSales: 0,
      supplierEarnings: 0,
      escrowHeld: 0,
    });

    return res.status(200).json({
      message: 'Supplier product management retrieved',
      data: {
        summary: {
          ...summary,
          grossSales: Math.round(summary.grossSales * 100) / 100,
          supplierEarnings: Math.round(summary.supplierEarnings * 100) / 100,
          escrowHeld: Math.round(summary.escrowHeld * 100) / 100,
        },
        products: rows,
        recentOrders: orders.slice(0, 10),
      },
      success: true,
    });
  } catch (error) {
    return res.status(500).json({
      message: 'Error retrieving product management',
      error: error.message,
      success: false,
    });
  }
};

export const createPartnerProduct = async (req, res) => {
  try {
    const { partner, error } = await supplierPartnerFor(req);
    if (error) return res.status(error.status).json({ message: error.message, success: false });
    const fields = cleanPartnerProductFields(req.body ?? {});
    if (!fields.name) {
      return res.status(400).json({ message: 'Product name is required', success: false });
    }
    if (!(Number(fields.supplierNetPrice) > 0)) {
      return res.status(400).json({ message: 'Enter the price you must receive for this product', success: false });
    }
    if (!(Number(fields.retailPrice) > 0)) {
      return res.status(400).json({ message: 'Enter the price partners should sell this product for', success: false });
    }
    if (!fields.location) {
      return res.status(400).json({ message: 'Add your state and city so nearby partners can find the product', success: false });
    }
    if (!fields.sku) fields.sku = generateProductSku(fields.category);
    const priced = applySupplierPricing(fields, {});
    const product = await ProductModel.create({
      ...priced,
      sku: fields.sku,
      supplierType: 'partner',
      supplierId: partner._id,
      supplierName: [partner.name, partner.surname].filter(Boolean).join(' ') || partner.username || 'Partner',
      approvalStatus: 'draft',
      status: 'draft',
      fulfilmentMode: 'supplier_drop_ship',
      stock: fields.stock ?? 0,
      deliveryStates: fields.deliveryStates ?? [fields.location.state],
      commissionable: true,
      pricingMode: 'both',
    });
    void recordAudit({
      actorId: req.auth.partnerId,
      action: 'product.partner.create',
      targetType: 'product',
      targetId: String(product._id),
      detail: { name: product.name, supplierNetPrice: product.supplierNetPrice, status: product.approvalStatus },
    });
    return res.status(201).json({
      message: 'Product draft created. Add media and submit it for approval.',
      data: product,
      success: true,
    });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ message: error.message, code: error.code, success: false });
    }
    return res.status(400).json({ message: error.message || 'Error creating product', success: false });
  }
};

export const updatePartnerProduct = async (req, res) => {
  try {
    const { partner, error } = await supplierPartnerFor(req);
    if (error) return res.status(error.status).json({ message: error.message, success: false });
    const existing = await ProductModel.findOne({
      _id: req.params.id,
      supplierType: 'partner',
      supplierId: partner._id,
    }).lean();
    if (!existing) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    if (existing.approvalStatus === 'pending') {
      return res.status(409).json({
        message: 'This product is waiting for admin approval. You can edit it after the review.',
        success: false,
      });
    }
    const fields = cleanPartnerProductFields(req.body ?? {});
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ message: 'Nothing to update', success: false });
    }
    const stockOnly = Object.keys(fields).every((key) => key === 'stock');
    const priced = applySupplierPricing({ ...existing, ...fields }, existing);
    const materialChange = !stockOnly && ['name', 'sku', 'category', 'shortDesc', 'desc', 'benefits', 'howToUse', 'deliveryNote', 'media', 'img', 'gallery', 'supplierNetPrice', 'retailPrice', 'location', 'deliveryStates']
      .some((key) => fields[key] !== undefined);

    const removedAssets = [];
    if (fields.media !== undefined) {
      const previous = mediaForProduct(existing);
      const nextIds = new Set(fields.media.map((item) => item.publicId).filter(Boolean));
      for (const item of previous) {
        if (item.publicId && !nextIds.has(item.publicId)) {
          removedAssets.push({
            publicId: item.publicId,
            resourceType: item.type === 'video' ? 'video' : 'image',
          });
        }
      }
    }

    const updated = await ProductModel.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          ...priced,
          ...(materialChange ? {
            approvalStatus: 'draft',
            status: 'draft',
            submittedAt: null,
            reviewedAt: null,
            reviewedBy: null,
            rejectionReason: '',
          } : {}),
        },
      },
      { new: true },
    ).lean();

    if (removedAssets.length > 0) {
      const mediaStore = productMediaStore();
      await Promise.all(removedAssets.map((asset) => (
        mediaStore.destroy(asset.publicId, { resourceType: asset.resourceType }).catch(() => null)
      )));
    }

    return res.status(200).json({ message: 'Product updated', data: updated, success: true });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ message: error.message, code: error.code, success: false });
    }
    return res.status(400).json({ message: error.message || 'Error updating product', success: false });
  }
};

export const submitPartnerProduct = async (req, res) => {
  try {
    const { partner, error } = await supplierPartnerFor(req);
    if (error) return res.status(error.status).json({ message: error.message, success: false });
    const existing = await ProductModel.findOne({
      _id: req.params.id,
      supplierType: 'partner',
      supplierId: partner._id,
    }).lean();
    if (!existing) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    if (existing.approvalStatus === 'pending') {
      return res.status(409).json({ message: 'This product is already waiting for approval', success: false });
    }
    const mediaCount = mediaForProduct(existing).length;
    if (mediaCount < 1) {
      return res.status(400).json({ message: 'Add at least one image or video before submitting', success: false });
    }
    if (!(Number(existing.supplierNetPrice) > 0)) {
      return res.status(400).json({ message: 'Set the price you must receive', success: false });
    }
    if (!(Number(existing.retailPrice) > 0)) {
      return res.status(400).json({ message: 'Set the price partners should sell at', success: false });
    }
    if (!existing.location?.state || !existing.location?.city) {
      return res.status(400).json({ message: 'Add your state and city before submitting', success: false });
    }
    const pricing = supplierPricingFields({}, existing);
    if (!pricing.canPublish) {
      return res.status(400).json({
        message: pricing.reasons[0] ?? 'Fix the pricing before submitting',
        code: 'PRODUCT_NOT_PUBLISHABLE',
        details: { reasons: pricing.reasons, warnings: pricing.warnings },
        success: false,
      });
    }
    const updated = await ProductModel.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          ...applySupplierPricing({}, existing),
          approvalStatus: 'pending',
          status: 'draft',
          submittedAt: new Date(),
          rejectionReason: '',
        },
      },
      { new: true },
    ).lean();
    void recordAudit({
      actorId: req.auth.partnerId,
      action: 'product.partner.submit',
      targetType: 'product',
      targetId: String(updated._id),
      detail: { name: updated.name, supplierNetPrice: updated.supplierNetPrice },
    });
    return res.status(200).json({ message: 'Product submitted for admin approval', data: updated, success: true });
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Error submitting product', success: false });
  }
};

export const listPartnerSubmissions = async (req, res) => {
  try {
    const status = cleanText(req.query.status, 30) || 'pending';
    const filter = { supplierType: 'partner' };
    if (status !== 'all') filter.approvalStatus = status;
    const rows = await ProductModel.find(filter).sort({ submittedAt: -1, createdAt: -1 }).lean();
    return res.status(200).json({ message: 'Partner submissions retrieved', data: rows, success: true });
  } catch (error) {
    return res.status(500).json({ message: 'Error retrieving submissions', error: error.message, success: false });
  }
};

export const approvePartnerProduct = async (req, res) => {
  try {
    const existing = await ProductModel.findOne({
      _id: req.params.id,
      supplierType: 'partner',
    }).lean();
    if (!existing) return res.status(404).json({ message: 'Partner product not found', success: false });
    if (mediaForProduct(existing).length < 1) {
      return res.status(400).json({ message: 'This product has no media to approve', success: false });
    }
    const pricing = supplierPricingFields(req.body ?? {}, existing);
    if (!pricing.canPublish) {
      return res.status(400).json({
        message: pricing.reasons[0] ?? 'Pricing must be fixed before approval',
        code: 'PRODUCT_NOT_PUBLISHABLE',
        details: { reasons: pricing.reasons, warnings: pricing.warnings },
        success: false,
      });
    }
    const now = new Date();
    const updated = await ProductModel.findByIdAndUpdate(
      existing._id,
      {
        $set: {
          ...applySupplierPricing(req.body ?? {}, existing),
          approvalStatus: 'approved',
          status: 'active',
          publishedAt: existing.publishedAt ?? now,
          approvedAt: now,
          reviewedAt: now,
          reviewedBy: req.auth.partnerId,
          rejectionReason: '',
        },
      },
      { new: true },
    ).lean();
    void recordAudit({
      actorId: req.auth.partnerId,
      action: 'product.partner.approve',
      targetType: 'product',
      targetId: String(updated._id),
      detail: { name: updated.name, supplierId: String(updated.supplierId), pricing: updated.supplierPricing },
    });
    return res.status(200).json({ message: 'Partner product approved', data: updated, success: true });
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Error approving product', success: false });
  }
};

export const rejectPartnerProduct = async (req, res) => {
  try {
    const reason = cleanText(req.body?.reason, 500);
    if (reason.length < 3) {
      return res.status(400).json({ message: 'Add a reason for the rejection', success: false });
    }
    const updated = await ProductModel.findOneAndUpdate(
      { _id: req.params.id, supplierType: 'partner' },
      {
        $set: {
          approvalStatus: 'rejected',
          status: 'draft',
          rejectionReason: reason,
          reviewedAt: new Date(),
          reviewedBy: req.auth.partnerId,
        },
      },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ message: 'Partner product not found', success: false });
    void recordAudit({
      actorId: req.auth.partnerId,
      action: 'product.partner.reject',
      targetType: 'product',
      targetId: String(updated._id),
      detail: { reason },
    });
    return res.status(200).json({ message: 'Partner product rejected', data: updated, success: true });
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Error rejecting product', success: false });
  }
};

export const suspendPartnerProduct = async (req, res) => {
  try {
    const updated = await ProductModel.findOneAndUpdate(
      { _id: req.params.id, supplierType: 'partner' },
      { $set: { approvalStatus: 'suspended', status: 'inactive' } },
      { new: true },
    ).lean();
    if (!updated) return res.status(404).json({ message: 'Partner product not found', success: false });
    void recordAudit({
      actorId: req.auth.partnerId,
      action: 'product.partner.suspend',
      targetType: 'product',
      targetId: String(updated._id),
    });
    return res.status(200).json({ message: 'Partner product suspended', data: updated, success: true });
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Error suspending product', success: false });
  }
};

export const uploadPartnerProductMedia = async (req, res) => {
  try {
    const product = await ProductModel.findOne({
      _id: req.params.id,
      supplierType: 'partner',
      supplierId: req.auth.partnerId,
    }).select('_id').lean();
    if (!product) return res.status(404).json({ message: 'Product not found', success: false });
    return uploadProductMedia(req, res);
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Unable to upload media', success: false });
  }
};

export const deletePartnerProductMedia = async (req, res) => {
  try {
    const product = await ProductModel.findOne({
      _id: req.params.id,
      supplierType: 'partner',
      supplierId: req.auth.partnerId,
    }).select('_id').lean();
    if (!product) return res.status(404).json({ message: 'Product not found', success: false });
    return deleteProductMedia(req, res);
  } catch (error) {
    return res.status(400).json({ message: error.message || 'Unable to remove media', success: false });
  }
};

export const previewProductPricing = async (req, res) => {
  try {
    const body = req.body ?? {};
    const result = computeProductPricing({
      mode: body.pricingMode ?? body.mode,
      price: body.price,
      partnerPrice: body.partnerPrice,
      retailPrice: body.retailPrice,
      commissionable: body.commissionable !== false,
      mentorBonus: body.mentorBonus ?? 0,
      costBreakdown: cleanCostBreakdown(body.costBreakdown) ?? {},
      policy: pricingOverrides(body),
    });
    res.status(200).json({ message: 'Pricing preview', data: result, success: true });
  } catch (error) {
    res.status(400).json({ message: error.message || 'Unable to calculate pricing', success: false });
  }
};

export const adminCreateProduct = async (req, res) => {
  try {
    const fields = cleanProductFields(req.body ?? {});
    if (!fields.name) {
      return res.status(400).json({ message: 'Product name is required', success: false });
    }
    if (!fields.sku) fields.sku = generateProductSku(fields.category);
    const requestedStatus = fields.publish === true ? 'active' : (fields.status ?? 'draft');
    if (requestedStatus !== 'draft' && fields.price === undefined) {
      return res.status(400).json({ message: 'Product name and price are required', success: false });
    }

    const pricing = pricingForProduct(fields, {});
    fields.status = requestedStatus;
    fields.supplierType = 'platform';
    fields.supplierId = null;
    fields.approvalStatus = 'approved';
    fields.fulfilmentMode = 'platform';
    fields.approvedAt = new Date();
    if (pricing) fields.pricing = pricing;
    if (requestedStatus === 'active') {
      assertPublishable({ ...fields, pricing }, {});
      fields.publishedAt = new Date();
    }

    const product = await ProductModel.create(persistedFields(fields));
    void recordAudit({
      actorId: req.auth?.partnerId, action: 'product.create',
      targetType: 'product', targetId: String(product._id),
      detail: {
        name: product.name,
        price: product.price,
        status: product.status,
        pricingStatus: product.pricing?.status ?? null,
      },
    });
    res.status(200).json({ message: 'Product created successfully!', data: product, success: true });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
        details: error.details,
        success: false,
      });
    }
    res.status(400).json({ message: error.message || 'Error creating product', success: false });
  }
};

export const adminUpdateProduct = async (req, res) => {
  try {
    const existing = await ProductModel.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    if (existing.supplierType === 'partner') {
      return res.status(400).json({
        message: 'Partner products are managed from the partner approval queue',
        success: false,
      });
    }
    const fields = cleanProductFields(req.body ?? {});
    if (Object.keys(fields).length === 0) {
      return res.status(400).json({ message: 'Nothing to update', success: false });
    }

    const targetStatus = fields.publish === true ? 'active' : (fields.status ?? existing.status);
    if (fields.publish === true) fields.status = 'active';
    const merged = { ...existing, ...fields };
    const pricing = pricingForProduct(fields, existing);
    if (pricing) fields.pricing = pricing;

    if (targetStatus === 'active') {
      if (fields.publish === true || existing.status !== 'active') {
        assertPublishable({ ...merged, pricing }, existing, {
          requireCosts: fields.publish === true || Boolean(merged.costBreakdown),
        });
      } else if (merged.costBreakdown) {
        // Editing an already-active product with a cost breakdown keeps the
        // profitability gate in force.
        assertPublishable({ ...merged, pricing }, existing);
      }
      if (existing.status !== 'active') fields.publishedAt = new Date();
    }

    const removedAssets = [];
    if (fields.media !== undefined) {
      const previous = Array.isArray(existing.media) ? existing.media : [];
      const nextIds = new Set(fields.media.map((item) => item.publicId).filter(Boolean));
      for (const item of previous) {
        if (item.publicId && !nextIds.has(item.publicId)) {
          removedAssets.push({
            publicId: item.publicId,
            resourceType: item.type === 'video' ? 'video' : 'image',
          });
        }
      }
    }

    const updated = await ProductModel.findByIdAndUpdate(
      req.params.id,
      { $set: persistedFields(fields) },
      { new: true },
    ).lean();
    if (!updated) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }

    if (removedAssets.length > 0) {
      const mediaStore = buildImageStore({
        ...(env.cloudinary ?? {}),
        folder: process.env.CLOUDINARY_PRODUCT_FOLDER || 'marketspase-products',
        label: 'Product media',
      });
      await Promise.all(removedAssets.map((asset) => (
        mediaStore.destroy(asset.publicId, { resourceType: asset.resourceType }).catch(() => null)
      )));
    }

    void recordAudit({
      actorId: req.auth?.partnerId, action: 'product.update',
      targetType: 'product', targetId: String(updated._id),
      detail: {
        fields: Object.keys(fields),
        status: updated.status,
        pricingStatus: updated.pricing?.status ?? null,
        platformContribution: updated.pricing?.platformContribution ?? null,
      },
    });
    res.status(200).json({ message: 'Product updated successfully!', data: updated, success: true });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
        details: error.details,
        success: false,
      });
    }
    res.status(400).json({ message: error.message || 'Error updating product', success: false });
  }
};

/** Explicit publish action used by the wizard and the product table. */
export const publishProduct = async (req, res) => {
  try {
    const existing = await ProductModel.findById(req.params.id).lean();
    if (!existing) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    if (existing.supplierType === 'partner') {
      return res.status(400).json({
        message: 'Partner products are published from the partner approval queue',
        success: false,
      });
    }
    const pricing = pricingForProduct({}, existing);
    assertPublishable({ ...existing, pricing }, existing);
    const updated = await ProductModel.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          status: 'active',
          pricing,
          publishedAt: existing.publishedAt ?? new Date(),
        },
      },
      { new: true },
    ).lean();
    void recordAudit({
      actorId: req.auth?.partnerId,
      action: 'product.publish',
      targetType: 'product',
      targetId: String(updated._id),
      detail: {
        pricingStatus: pricing?.status ?? null,
        platformContribution: pricing?.platformContribution ?? null,
      },
    });
    res.status(200).json({ message: 'Product published', data: updated, success: true });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
        details: error.details,
        success: false,
      });
    }
    res.status(400).json({ message: error.message || 'Unable to publish product', success: false });
  }
};

const productMediaStore = () => buildImageStore({
  ...(env.cloudinary ?? {}),
  folder: process.env.CLOUDINARY_PRODUCT_FOLDER || 'marketspase-products',
  label: 'Product media',
});

const syncProductMediaLegacy = (product) => {
  const media = Array.isArray(product.media) ? product.media : [];
  const legacy = mediaToLegacyFields(media);
  product.img = legacy.img;
  product.gallery = legacy.gallery;
};

export const uploadProductMedia = async (req, res) => {
  const product = await ProductModel.findById(req.params.id);
  let stored = null;
  try {
    if (!product) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    if (!req.file?.buffer) {
      return res.status(400).json({ message: 'Choose an image or video to upload', success: false });
    }
    const current = mediaForProduct(product.toObject());
    if (current.length >= 5) {
      return res.status(400).json({ message: 'A product can have at most 5 media items', success: false });
    }
    const type = String(req.file.mimetype ?? '').startsWith('video/') ? 'video' : 'image';
    if (type === 'image' && req.file.size > 8 * 1024 * 1024) {
      return res.status(400).json({ message: 'Images must be 8 MB or smaller', success: false });
    }
    const mediaStore = productMediaStore();
    stored = await mediaStore.upload(req.file.buffer, {
      resourceType: type,
      publicId: `product-${product._id}-${Date.now()}-${randomUUID().slice(0, 8)}`,
    });
    const media = {
      type,
      url: stored.url,
      publicId: stored.publicId,
      thumbnailUrl: stored.thumbnailUrl || (type === 'image' ? stored.url : ''),
      width: stored.width ?? null,
      height: stored.height ?? null,
      duration: stored.duration ?? null,
      order: current.length,
    };
    if (!Array.isArray(product.media)) product.media = [];
    if (product.media.length === 0) {
      // Preserve legacy img/gallery URLs when the first real upload happens.
      product.media.push(...mediaForProduct(product.toObject()).map((item, index) => ({
        ...item,
        order: index,
      })));
      media.order = product.media.length;
    }
    product.media.push(media);
    syncProductMediaLegacy(product);
    await product.save();
    void recordAudit({
      actorId: req.auth?.partnerId,
      action: 'product.media.add',
      targetType: 'product',
      targetId: String(product._id),
      detail: { type, publicId: stored.publicId, count: product.media.length },
    });
    const saved = product.media[product.media.length - 1];
    return res.status(200).json({
      message: `${type === 'video' ? 'Video' : 'Image'} uploaded`,
      data: {
        id: String(saved._id),
        type: saved.type,
        url: saved.url,
        publicId: saved.publicId,
        thumbnailUrl: saved.thumbnailUrl,
        width: saved.width,
        height: saved.height,
        duration: saved.duration,
        order: saved.order,
      },
      success: true,
    });
  } catch (error) {
    if (stored?.publicId) {
      await productMediaStore().destroy(stored.publicId, { resourceType: stored.resourceType }).catch(() => null);
    }
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ message: error.message, code: error.code, success: false });
    }
    return res.status(400).json({ message: error.message || 'Unable to upload media', success: false });
  }
};

export const deleteProductMedia = async (req, res) => {
  try {
    const product = await ProductModel.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    const media = Array.isArray(product.media) ? product.media : [];
    const item = media.id?.(req.params.mediaId)
      ?? media.find((entry) => String(entry.publicId) === String(req.params.mediaId));
    if (!item) {
      return res.status(404).json({ message: 'Media item not found', success: false });
    }
    if (product.status === 'active' && media.length <= 1) {
      return res.status(400).json({
        message: 'An active product must keep at least one image or video',
        success: false,
      });
    }
    const publicId = item.publicId;
    const resourceType = item.type === 'video' ? 'video' : 'image';
    item.deleteOne();
    syncProductMediaLegacy(product);
    await product.save();
    if (publicId) {
      await productMediaStore().destroy(publicId, { resourceType }).catch(() => null);
    }
    void recordAudit({
      actorId: req.auth?.partnerId,
      action: 'product.media.remove',
      targetType: 'product',
      targetId: String(product._id),
      detail: { publicId, resourceType },
    });
    return res.status(200).json({ message: 'Media removed', data: { id: req.params.mediaId }, success: true });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({ message: error.message, code: error.code, success: false });
    }
    return res.status(400).json({ message: error.message || 'Unable to remove media', success: false });
  }
};


  
// get all products
export const getAllProducts = async (req, res) => {
    try {
      const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
      const skip = Math.max(Number(req.query.skip) || 0, 0);
      const q = cleanText(req.query.q, 120);
      const filter = {
        $and: [
          { status: { $nin: ['draft', 'inactive', 'archived'] } },
          approvedProductMatch,
        ],
      };
      if (q) {
        const regex = new RegExp(escapeRegex(q), 'i');
        filter.$and.push({
          $or: [
            { name: regex },
            { shortDesc: regex },
            { desc: regex },
            { category: regex },
            { sku: regex },
          ],
        });
      }
      // Hidden rows stay in the database for order history, but never show
      // in the member/partner catalog. Nearby suppliers rank first; the
      // catalog still keeps far products visible.
      const buyer = {
        state: cleanText(req.query.state, 120),
        city: cleanText(req.query.city, 120),
        area: cleanText(req.query.area, 120),
      };
      const [products, total] = await Promise.all([
        ProductModel.find(filter)
          .select('-cogs -shippingCost -retailPrice -commissionable -costBreakdown -pricing -mentorBonus -supplierNetPrice -platformMargin -platformMarginRate')
          .limit(500)
          .lean(),
        ProductModel.countDocuments(filter),
      ]);
      const ranked = sortProductsByProximity(products, buyer);
      const page = ranked.slice(skip, skip + limit);

      if (q && total === 0 && mongoose.connection?.readyState === 1) {
        void SearchMissModel.create({
          q,
          partnerId: null,
          groups: { products: 0 },
        }).catch(() => null);
      }

      res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.status(200).json({
        message: 'Products retrieved successfully!',
        data: page.map(toPublicProduct),
        meta: {
          q: q || null,
          count: page.length,
          total,
          limit,
          skip,
          hasMore: skip + page.length < Math.min(total, ranked.length),
          next_action: skip + page.length < Math.min(total, ranked.length) ? 'load_more' : null,
        },
        success: true,
      });

    } catch (error) {
      res.status(500).json({
        message: 'Error retrieving products',
        error: error.message,
        success: false,
      });
    }
  };

// Admin catalog: full docs including cost/commission fields.
export const listProductsForAdmin = async (req, res) => {
  try {
    const limit = Math.min(Math.max(Number(req.query.limit) || 200, 1), 500);
    const skip = Math.max(Number(req.query.skip) || 0, 0);
    const [products, total] = await Promise.all([
      ProductModel.find({}).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      ProductModel.countDocuments({}),
    ]);
    res.status(200).json({
      message: 'Products retrieved successfully!',
      data: products,
      meta: {
        count: products.length,
        total,
        limit,
        skip,
        hasMore: skip + products.length < total,
        next_action: skip + products.length < total ? 'load_more' : null,
      },
      success: true,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Error retrieving products',
      error: error.message,
      success: false,
    });
  }
};

// Partner-only resale catalog: partner price and suggested retail.
export const listResaleProducts = async (req, res) => {
  try {
    const partner = await PartnersModel.findById(req.auth?.partnerId)
      .select('accountState kycStatus suspendedAt')
      .lean();
    if (!partner || !canBuyResale(partner)) {
      return res.status(403).json({
        message: 'Resale pricing is available to verified partners',
        success: false,
      });
    }

    const products = await ProductModel.find({
      $and: [
        {
          status: { $nin: ['draft', 'inactive', 'archived'] },
          partnerPrice: { $gt: 0 },
          pricingMode: { $ne: 'direct' },
        },
        approvedProductMatch,
      ],
    })
      .select('name img gallery media category shortDesc price partnerPrice retailPrice stock featured sortOrder supplierType supplierId supplierName fulfilmentMode location deliveryStates')
      .sort({ sortOrder: 1, createdAt: -1 })
      .lean();

    const buyer = {
      state: cleanText(req.query.state, 120),
      city: cleanText(req.query.city, 120),
      area: cleanText(req.query.area, 120),
    };
    const ranked = sortProductsByProximity(products, buyer);
    res.status(200).json({
      message: 'Resale products retrieved successfully!',
      data: ranked.map((product) => toPublicProduct(product, { includeResale: true })),
      success: true,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Error retrieving resale products',
      error: error.message,
      success: false,
    });
  }
};

// get one product for the full product page
export const getProductById = async (req, res) => {
  try {
    const { id } = req.params;
    if (!/^[a-fA-F0-9]{24}$/.test(String(id))) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    const product = await ProductModel.findOne({
      $and: [
        { _id: id, status: { $nin: ['draft', 'inactive', 'archived'] } },
        approvedProductMatch,
      ],
    })
      .select('-cogs -shippingCost -commissionable -costBreakdown -pricing -mentorBonus -supplierNetPrice -platformMargin -platformMarginRate')
      .lean();
    if (!product) {
      return res.status(404).json({ message: 'Product not found', success: false });
    }
    res.set('Cache-Control', 'public, max-age=120, stale-while-revalidate=600');
    res.status(200).json({
      message: 'Product retrieved successfully!',
      data: toPublicProduct(product),
      success: true,
    });
  } catch (error) {
    res.status(500).json({
      message: 'Error retrieving product',
      error: error.message,
      success: false,
    });
  }
};


// Save cart  
export const Savecart = async (req, res) => {  
  try {  
    const { products } = req.body;
    const partnerId = req.auth?.partnerId;

    if (!partnerId) {
      return res.status(401).json({
        message: 'Sign in to place an order',
        success: false,
      });
    }

    // Find the partner by ID  
    const partner = await PartnersModel.findById(partnerId);  
    if (!partner) {  
      return res.status(400).json({  
        message: 'Partner not found',  
        success: false,
      });  
    }  

    const shipping = cleanShipping(req.body.shipping) ?? cleanShipping({
      fullName: [partner.name, partner.surname].filter(Boolean).join(' '),
      phone: partner.phone,
      street: partner.address?.street,
      city: partner.address?.city,
      state: partner.address?.state,
      country: partner.address?.country,
    });
    if (!shipping) {
      return res.status(400).json({
        message: 'Add a delivery address before placing this order',
        success: false,
      });
    }

    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({
        message: 'Your cart is empty',
        success: false,
      });
    }

    const commissionPlan = productCommissionPlan();
    const orderNumber = productOrderNumber();
    const cartProducts = [];
    const marginLines = [];
    const productNames = new Map();
    const supplierIds = new Set();
    let hasPlatformProduct = false;
    let supplierAmount = 0;
    let platformMarginAmount = 0;
    let commissionAmount = 0;
    let totalCost = 0;

    for (const productData of products) {  
      const product = await ProductModel.findOne({
        $and: [
          { _id: productData._id, status: { $nin: ['draft', 'inactive', 'archived'] } },
          approvedProductMatch,
        ],
      });
      if (!product) {  
        return res.status(400).json({
          message: 'One of the products in your cart is no longer available. Remove it and try again.',
          success: false,
        });
      }  

      const quantity = Number(productData.quantity);  
      if (!Number.isFinite(quantity) || quantity <= 0) {
        return res.status(400).json({
          message: 'Every cart item needs a quantity of at least one',
          success: false,
        });
      }

      const lineMode = productData.saleMode === 'resale' ? 'resale' : 'personal';
      const prices = resalePrices(product);
      const unitPrice = lineMode === 'resale' ? prices.partnerPrice : Number(product.price);
      const retailPrice = lineMode === 'resale' ? prices.retailPrice : 0;

      if (lineMode === 'resale' && !canBuyResale(partner)) {
        return res.status(403).json({
          message: 'Resale pricing is available to verified partners',
          success: false,
        });
      }

      if (!Number.isFinite(unitPrice) || unitPrice <= 0) {
        return res.status(400).json({
          message: lineMode === 'resale'
            ? `Product "${product.name ?? 'item'}" does not have a resale price yet. Contact support.`
            : `Product "${product.name ?? 'item'}" is price-on-request. Contact support before ordering.`,
          success: false,
        });
      }

      const supplierType = product.supplierType === 'partner' ? 'partner' : 'platform';
      const supplierId = supplierType === 'partner' ? product.supplierId : null;
      if (supplierType === 'partner') {
        if (!supplierId) {
          return res.status(400).json({
            message: `Product "${product.name ?? 'item'}" has no supplier account. Contact support.`,
            success: false,
          });
        }
        supplierIds.add(String(supplierId));
      } else {
        hasPlatformProduct = true;
      }

      const cogs = supplierType === 'partner'
        ? Math.max(Number(product.supplierNetPrice) || 0, 0)
        : Math.max(Number(product.cogs) || 0, 0);
      const shippingCost = Math.max(Number(product.shippingCost) || 0, 0);
      const commissionable = product.commissionable !== false && cogs > 0;
      const stockTracked = isStockTracked(product);
      const productId = String(product._id);
      const platformMargin = supplierType === 'partner'
        ? Math.max(Number(product.platformMargin) || 0, 0)
        : Math.max(unitPrice - cogs - shippingCost, 0);
      const lineCommission = supplierType === 'partner'
        ? Math.max(Number(product.pricing?.commission) || (commissionable ? platformMargin * 0.185 : 0), 0)
        : 0;

      totalCost += unitPrice * quantity;
      if (supplierType === 'partner') {
        supplierAmount += cogs * quantity;
        platformMarginAmount += platformMargin * quantity;
        commissionAmount += lineCommission * quantity;
      }
      cartProducts.push({
        product: product._id,
        quantity,
        price: unitPrice,
        cogs,
        shippingCost,
        commissionable,
        saleMode: lineMode,
        retailPrice,
        stockTracked,
        supplierType,
        supplierId,
        supplierNetPrice: supplierType === 'partner' ? cogs : 0,
        platformMargin,
        commissionAmount: lineCommission,
      });
      marginLines.push({ price: unitPrice, quantity, cogs, shippingCost, commissionable });

      productNames.set(productId, product.name ?? 'Product');
    }  

    if (supplierIds.size > 1) {
      return res.status(400).json({
        message: 'Order partner-supplied products from one supplier at a time.',
        success: false,
      });
    }
    if (supplierIds.size === 1 && hasPlatformProduct) {
      return res.status(400).json({
        message: 'Check out partner-supplied products separately from MarketSpase products.',
        success: false,
      });
    }

    const stockRequired = aggregateStockRequirements(cartProducts);

    if (totalCost <= 0 || cartProducts.length === 0) {
      return res.status(400).json({
        message: 'Order total must be greater than zero',
        success: false,
      });
    }

    const saleMode = cartSaleMode(cartProducts);
    const { grossMargin, commissionableMargin } = summarizeProductMargins(marginLines);
    const now = new Date();

    // Stock, wallet debit, ledger row and order commit together. If any step
    // fails the whole transaction rolls back, so stock cannot leak and money
    // cannot be debited without an order.
    const { cart } = await runInTransaction(async (session) => {
      const opts = session ? { session } : {};

      for (const [productId, quantity] of stockRequired) {
        const reserved = await ProductModel.findOneAndUpdate(
          { _id: productId, stock: { $gte: quantity } },
          { $inc: { stock: -quantity } },
          { new: true, ...opts },
        );
        if (!reserved) {
          throw new AppError(
            `Not enough stock for ${productNames.get(productId) ?? 'a product'}. Reduce the quantity or remove it.`,
            409,
            'INSUFFICIENT_STOCK',
          );
        }
      }

      const debit = await debitPartnerWallet(
        { partners: PartnersModel },
        { partnerId, amountNgn: totalCost },
        opts,
      );
      if (!debit) {
        throw new AppError('Insufficient wallet balance', 409, 'INSUFFICIENT_BALANCE');
      }
      const buyer = debit.partner;

      await TransactionModel.create(
        [{
          partnerId,
          amount: totalCost,
          bonusAmount: debit.bonusUsed,
          balanceBefore: Number(buyer.balance ?? 0) + Number(totalCost),
          balanceAfter: buyer.balance ?? null,
          status: 'Completed',
          paymentMethod: 'Product Purchase',
          transactionType: 'Debit',
          reference: orderNumber,
          date: now,
        }],
        opts,
      );

      const [created] = await CartModel.create(
        [{
          orderNumber,
          products: cartProducts,
          totalCost,
          grossMargin,
          commissionableMargin,
          commissionPlan,
          saleMode,
          shipping,
          paymentMethod: 'Wallet',
          paymentReference: orderNumber,
          partner: partnerId,
          supplierType: supplierIds.size === 1 ? 'partner' : 'platform',
          supplierId: supplierIds.size === 1 ? [...supplierIds][0] : null,
          supplierAmount: Math.round(supplierAmount * 100) / 100,
          platformMarginAmount: Math.round(platformMarginAmount * 100) / 100,
          commissionAmount: Math.round(commissionAmount * 100) / 100,
          escrow: supplierIds.size === 1
            ? { status: 'held', amount: totalCost, heldAt: now, note: 'Held until supplier fulfilment' }
            : { status: 'none' },
        }],
        opts,
      );

      return { cart: created, buyer };
    });

    // Growth-plan orders accrue here. A failure never blocks the paid order;
    // fulfilment retries the accrual before releasing.
    let commission = null;
    if (commissionPlan === 'growth') {
      try {
        const result = await new AccrueProductCommissionsUseCase({ repo: productCommissionRepo() })
          .execute(cart._id);
        commission = {
          entries: result.entries?.length ?? 0,
          deduped: !!result.deduped,
        };
      } catch (commissionError) {
        console.error('Product commission accrual failed:', commissionError?.message ?? commissionError);
        commission = { error: true };
      }
    }

    // Mail is best-effort: a provider failure must not make the client think
    // the paid order failed.
    try {
      const emailSubject = `Product order ${orderNumber}`;
      const emailMessage = `
          <h1>New product order</h1>
          <p>Order ${orderNumber ?? 'unknown'} has been paid from the wallet.</p>
          <p>Buyer: ${shipping?.fullName ?? 'Unknown'} (${shipping?.phone ?? 'no phone'})</p>
          <p>Deliver to: ${shipping?.street ?? ''}, ${shipping?.city ?? ''}, ${shipping?.state ?? ''}, ${shipping?.country ?? ''}</p>
      `;
      for (const email of ['ago.fnc@gmail.com']) {
        await sendEmail(email, emailSubject, emailMessage);
      }
    } catch (emailError) {
      console.error('Product order email failed:', emailError?.message ?? emailError);
    }

    res.status(200).json({
        message: 'Order placed successfully',
        success: true,
        data: {
          cartId: cart._id,
          orderNumber,
          commissionPlan,
          commission,
        },
    });
  } catch (error) {
    if (error?.statusCode) {
      return res.status(error.statusCode).json({
        message: error.message,
        code: error.code,
        success: false,
      });
    }
    res.status(500).json({
        message: 'Failed to save cart',
        error: error.message,
        success: false,
    });
  }
}

// Fetch all carts
export const GetAllCartsBy = async (req, res) => {  
  try {  
    const { partnerId } = req.params;   
    if (!req.auth?.partnerId || String(req.auth.partnerId) !== String(partnerId)) {
      return res.status(403).json({
        message: 'You can only view your own orders',
        success: false,
      });
    }

    // Fetch carts and populate the products field. Cost/margin snapshots are
    // internal — the buyer sees what they paid, not what the platform paid.
    const carts = await CartModel.find({ partner: partnerId })
      .select('-grossMargin -commissionableMargin -commissionPlan -products.cogs -products.shippingCost -products.commissionable')
      .sort({ createdAt: -1 })
      .populate({  
        path: 'products.product', // Populate the product field within products  
        model: 'Product', // Specify the model to populate
        select: 'name price img category desc',
      });  

    res.status(200).json({
        data: carts, 
        message: 'Carts retrieved successfully', 
        success: true
    });  
  } catch (error) {  
    res.status(500).json({ 
        message: 'Failed to fetch carts',
         error: error.message,
        success: false,
    });  
  }  
}