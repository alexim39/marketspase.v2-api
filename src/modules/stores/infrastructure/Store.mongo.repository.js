import mongoose from 'mongoose';
import crypto from 'node:crypto';
import {
  ConflictException,
  NotFoundException,
  ValidationException,
} from '../../../shared/domain/AppError.js';
import { CartModel, ProductModel } from '../../../apps/product/models/product.model.js';
import { PartnersModel, runInTransaction } from '../../identity-access/infrastructure/Auth.models.js';
import { partnerCapabilities } from '../../identity-access/domain/PartnerCapabilities.js';
import {
  StoreInventoryModel,
  StoreModel,
  StoreOrderModel,
  StoreProductModel,
  StoreStockLedgerModel,
} from './Store.models.js';
import { StoreAnalyticsRepository } from './StoreAnalytics.mongo.repository.js';
import { refreshStoreInStock } from './StoreInventoryFlags.js';
import { toCsv, parseCsv } from '../domain/StoreProductCsv.js';

const hasId = (value) => /^[a-fA-F0-9]{24}$/.test(String(value ?? ''));
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const money = (value) => Math.round((Number(value) || 0) * 100) / 100;
const escapeRegex = (value) => String(value ?? '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const encodeStoreCursor = (updatedAt, id) => Buffer.from(JSON.stringify({
  at: new Date(updatedAt).toISOString(),
  id: String(id),
})).toString('base64url');
const decodeStoreCursor = (cursor) => {
  if (!cursor) return null;
  try {
    const raw = JSON.parse(Buffer.from(String(cursor), 'base64url').toString('utf8'));
    const at = new Date(raw?.at);
    if (!raw?.id || Number.isNaN(at.getTime()) || !/^[a-fA-F0-9]{24}$/.test(String(raw.id))) {
      return null;
    }
    return { at, id: new mongoose.Types.ObjectId(String(raw.id)) };
  } catch {
    return null;
  }
};
const labelOf = (partner) => (
  [partner?.name, partner?.surname].filter(Boolean).join(' ') || partner?.username || 'Partner'
);

const canSupply = (partner) => partnerCapabilities(partner).canSupplyProducts;
const canRunStore = (partner) => partnerCapabilities(partner).canOpenStore;

const activeSupplierIds = async (products = []) => {
  const ids = [...new Set(
    products
      .filter((product) => product?.supplierType === 'partner' && product?.supplierId)
      .map((product) => String(product.supplierId)),
  )];
  if (ids.length === 0) return new Set();
  const suppliers = await PartnersModel.find({ _id: { $in: ids } })
    .select('accountState kycStatus suspendedAt')
    .lean();
  return new Set(suppliers.filter(canSupply).map((supplier) => String(supplier._id)));
};

const visibleBySupplier = (product, supplierIds) => {
  if (product?.supplierType !== 'partner') return true;
  if (!product?.supplierId) return false;
  return supplierIds.has(String(product.supplierId));
};

const legacyProductMedia = (product = {}) => {
  const urls = [product.image, ...(product.images ?? [])]
    .map((url) => String(url ?? '').trim())
    .filter(Boolean);
  return [...new Set(urls)].slice(0, 5).map((url, index) => ({
    type: 'image',
    url,
    thumbnailUrl: url,
    order: index,
  }));
};

const mergeCatalogMedia = (listing, product) => {
  if (!product) return listing;
  const media = Array.isArray(product.media) && product.media.length > 0
    ? product.media
    : listing.media;
  return {
    ...listing,
    media: media ?? [],
    image: product.img || listing.image,
    images: (product.gallery?.length ? product.gallery : listing.images) ?? [],
  };
};

const publicProduct = (product) => {
  const media = Array.isArray(product.media) && product.media.length > 0
    ? product.media.map((item, index) => ({
      type: item.type === 'video' ? 'video' : 'image',
      url: item.url ?? '',
      thumbnailUrl: item.thumbnailUrl ?? (item.type === 'video' ? '' : item.url ?? ''),
      width: item.width ?? null,
      height: item.height ?? null,
      duration: item.duration ?? null,
      order: Number.isFinite(Number(item.order)) ? Number(item.order) : index,
    })).sort((a, b) => a.order - b.order)
    : legacyProductMedia(product);
  return {
    id: String(product._id),
    productId: String(product.productId),
    name: product.name,
    image: product.image ?? '',
    images: product.images ?? [],
    media,
    category: product.category ?? 'Essentials',
    shortDesc: product.shortDesc ?? '',
    description: product.description ?? '',
    retailPrice: Number(product.retailPrice) || 0,
    compareAtPrice: Number(product.compareAtPrice) || 0,
    optionName: product.optionName ?? '',
    optionName2: product.optionName2 ?? '',
    variants: (product.variants ?? []).map((variant) => ({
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
    stock: Number(product.stock) || 0,
    lowStockThreshold: Number(product.lowStockThreshold ?? 5),
    soldCount: Number(product.soldCount) || 0,
    ratingAvg: Number(product.ratingAvg) || 0,
    ratingCount: Number(product.ratingCount) || 0,
    status: product.status,
    supplier: product.supplierType === 'partner'
      ? {
        id: String(product.supplierId ?? ''),
        name: product.supplierName ?? 'MarketSpase partner',
        type: 'partner',
        fulfilmentMode: product.fulfilmentMode ?? 'supplier_drop_ship',
      }
      : { id: null, name: 'MarketSpase', type: 'platform', fulfilmentMode: 'store' },
    fulfilmentMode: product.fulfilmentMode ?? 'store',
  };
};

const publicStore = (store, productCount = 0, categories = []) => ({
  id: String(store._id),
  slug: store.slug,
  name: store.name || store.slug,
  tagline: store.tagline ?? '',
  bio: store.bio ?? '',
  logo: store.logo ?? '',
  banner: store.banner ?? '',
  whatsapp: store.whatsapp ?? '',
  phone: store.phone ?? '',
  instagram: store.instagram ?? '',
  tiktok: store.tiktok ?? '',
  facebook: store.facebook ?? '',
  x: store.x ?? '',
  youtube: store.youtube ?? '',
  deliveryNote: store.deliveryNote ?? '',
  deliveryFee: Number(store.deliveryFee) || 0,
  freeDeliveryThreshold: Number(store.freeDeliveryThreshold) || 0,
  pickupEnabled: store.pickupEnabled === true,
  pickupAddress: store.pickupAddress ?? '',
  deliveryEstimate: store.deliveryEstimate ?? '',
  deliveryZones: (store.deliveryZones ?? []).map((zone) => ({
    states: (zone.states ?? []).map((state) => String(state ?? '').trim()).filter(Boolean),
    fee: Number(zone.fee) || 0,
  })),
  returnPolicy: store.returnPolicy ?? '',
  paused: store.paused === true,
  pauseNote: store.pauseNote ?? '',
  recoveryEnabled: store.recoveryEnabled !== false,
  recoveryDelayHours: Number(store.recoveryDelayHours) || 2,
  reviewRequestEnabled: store.reviewRequestEnabled !== false,
  reviewRequestDelayDays: Number(store.reviewRequestDelayDays) || 3,
  lowStockAlertsEnabled: store.lowStockAlertsEnabled !== false,
  location: store.location ?? null,
  status: store.status,
  productCount,
  categories,
  inStockCount: Number(store.inStockCount) || 0,
});

const privateStore = (store) => ({
  ...publicStore(store),
  autoPublish: store.autoPublish === true,
  createdAt: store.createdAt,
  updatedAt: store.updatedAt,
});

export class StoreRepository {
  async ensureStore(partnerId) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    const partnerDoc = await PartnersModel.findById(partnerId)
      .select('name surname username storeSlug phone profileImage accountState kycStatus suspendedAt address');
    if (!partnerDoc) throw new NotFoundException('Partner not found');
    const partner = partnerDoc.toObject({ getters: true });
    const capabilities = partnerCapabilities(partner);
    if (!capabilities.canOpenStore) {
      if (capabilities.suspended) {
        throw new ValidationException('Suspended accounts cannot open a store');
      }
      if (!capabilities.kycVerified) {
        throw new ValidationException('Complete identity verification before opening a store');
      }
      throw new ValidationException('Your account cannot open a store right now');
    }
    const slug = String(partner.username ?? '').trim().toLowerCase();
    if (!slug) throw new ValidationException('Set a username before opening a store');

    const location = {
      country: partner.address?.country || 'Nigeria',
      state: partner.address?.state || '',
      city: partner.address?.city || '',
      area: '',
    };
    const store = await StoreModel.findOneAndUpdate(
      { partnerId },
      {
        $setOnInsert: {
          partnerId,
          slug,
          name: labelOf(partner),
          logo: partner.profileImage ?? '',
          whatsapp: partner.phone ?? '',
          phone: partner.phone ?? '',
          status: 'draft',
        },
        $set: { location },
      },
      { new: true, upsert: true, setDefaultsOnInsert: true },
    ).lean();
    if (store?.slug && partner.storeSlug !== store.slug) {
      await PartnersModel.updateOne(
        { _id: partnerId },
        { $set: { storeSlug: store.slug } },
      ).catch(() => null);
    }
    return store;
  }

  async getMyStore(partnerId) {
    const store = await this.ensureStore(partnerId);
    const [published, draft, paused, pendingReceipts] = await Promise.all([
      StoreProductModel.countDocuments({ partnerId, status: 'published' }),
      StoreProductModel.countDocuments({ partnerId, status: 'draft' }),
      StoreProductModel.countDocuments({ partnerId, status: 'paused' }),
      CartModel.countDocuments({
        partner: partnerId,
        orderStatus: 'Fulfilled',
        storeReceivedAt: null,
        'products.saleMode': 'resale',
      }),
    ]);
    return {
      store: privateStore(store),
      counts: { published, draft, paused, pendingReceipts },
    };
  }

  async updateMyStore(partnerId, body = {}) {
    const store = await this.ensureStore(partnerId);
    const fields = {};

    for (const [key, max] of [
      ['name', 120],
      ['tagline', 180],
      ['bio', 4000],
      ['logo', 500],
      ['banner', 500],
      ['whatsapp', 40],
      ['phone', 40],
      ['instagram', 500],
      ['tiktok', 500],
      ['facebook', 500],
      ['x', 500],
      ['youtube', 500],
      ['deliveryNote', 2000],
      ['pickupAddress', 500],
      ['deliveryEstimate', 120],
      ['returnPolicy', 2000],
      ['pauseNote', 300],
    ]) {
      if (body[key] !== undefined) fields[key] = text(body[key], max);
    }
    if (body.deliveryFee !== undefined) {
      const fee = Number(body.deliveryFee);
      if (!Number.isFinite(fee) || fee < 0) {
        throw new ValidationException('Delivery fee must be zero or more');
      }
      fields.deliveryFee = money(fee);
    }
    if (body.freeDeliveryThreshold !== undefined) {
      const threshold = Number(body.freeDeliveryThreshold);
      if (!Number.isFinite(threshold) || threshold < 0) {
        throw new ValidationException('Free delivery threshold must be zero or more');
      }
      fields.freeDeliveryThreshold = money(threshold);
    }
    if (body.pickupEnabled !== undefined) fields.pickupEnabled = body.pickupEnabled === true;
    if (body.deliveryZones !== undefined) {
      const zones = Array.isArray(body.deliveryZones) ? body.deliveryZones : [];
      if (zones.length > 20) throw new ValidationException('A store can have at most 20 delivery zones');
      fields.deliveryZones = zones.map((zone) => {
        const states = [...new Set((Array.isArray(zone?.states) ? zone.states : [])
          .map((state) => text(state, 80))
          .filter(Boolean))];
        if (states.length === 0) throw new ValidationException('Each delivery zone needs at least one state');
        const fee = Number(zone?.fee);
        if (!Number.isFinite(fee) || fee < 0) throw new ValidationException('Zone delivery fee must be zero or more');
        return { states, fee: money(fee) };
      });
    }
    if (body.paused !== undefined) fields.paused = body.paused === true;
    if (body.recoveryEnabled !== undefined) fields.recoveryEnabled = body.recoveryEnabled === true;
    if (body.recoveryDelayHours !== undefined) {
      fields.recoveryDelayHours = Math.min(Math.max(Math.round(Number(body.recoveryDelayHours) || 2), 1), 168);
    }
    if (body.reviewRequestEnabled !== undefined) {
      fields.reviewRequestEnabled = body.reviewRequestEnabled === true;
    }
    if (body.reviewRequestDelayDays !== undefined) {
      fields.reviewRequestDelayDays = Math.min(Math.max(Math.round(Number(body.reviewRequestDelayDays) || 3), 1), 30);
    }
    if (body.lowStockAlertsEnabled !== undefined) {
      fields.lowStockAlertsEnabled = body.lowStockAlertsEnabled === true;
    }
    if (body.autoPublish !== undefined) fields.autoPublish = body.autoPublish === true;
    if (body.status !== undefined) {
      if (!['draft', 'published'].includes(body.status)) {
        throw new ValidationException('Store status must be draft or published');
      }
      // A store can open before its first listing. It will be reachable by
      // direct link right away and enters the public directory once at least
      // one in-stock listing is published.
      fields.status = body.status;
    }

    if (fields.name === '') fields.name = store.slug;
    const updated = await StoreModel.findByIdAndUpdate(store._id, { $set: fields }, { new: true }).lean();
    return privateStore(updated);
  }

  async exportProductsCsv(partnerId) {
    const products = await StoreProductModel.find({ partnerId })
      .sort({ name: 1, createdAt: 1 })
      .lean();
    const header = [
      'product_id', 'variant_id', 'name', 'option_name', 'option_value',
      'option_name_2', 'option_value_2', 'price', 'compare_at_price',
      'stock', 'low_stock_threshold', 'status',
    ];
    const rows = [header];
    for (const product of products) {
      const variants = product.variants ?? [];
      if (variants.length === 0) {
        rows.push([
          String(product._id), '', product.name, '', '', '', '',
          product.retailPrice ?? 0, product.compareAtPrice ?? 0,
          product.stock ?? 0, product.lowStockThreshold ?? 5, product.status,
        ]);
        continue;
      }
      for (const variant of variants) {
        rows.push([
          String(product._id), variant.id, product.name,
          product.optionName ?? '', variant.value ?? '',
          product.optionName2 ?? '', variant.value2 ?? '',
          variant.price ?? 0, variant.compareAtPrice ?? 0,
          variant.stock ?? 0, product.lowStockThreshold ?? 5, product.status,
        ]);
      }
    }
    return toCsv(rows);
  }

  /**
   * Update prices, stock and thresholds from a CSV export. Product identity
   * cannot be changed here; unknown rows are reported and skipped.
   */
  async importProductsCsv(partnerId, text) {
    const rows = parseCsv(text);
    if (rows.length < 2) throw new ValidationException('CSV must include a header and at least one row');
    const headers = rows[0].map((value) => String(value ?? '').trim().toLowerCase());
    const index = (name) => headers.indexOf(name);
    const required = ['product_id', 'price', 'stock'];
    for (const name of required) {
      if (index(name) < 0) throw new ValidationException(`CSV is missing the ${name} column`);
    }
    const cell = (row, name) => {
      const at = index(name);
      return at >= 0 ? String(row[at] ?? '').trim() : '';
    };
    const groups = new Map();
    const errors = [];
    for (let i = 1; i < rows.length; i += 1) {
      const row = rows[i];
      const line = i + 1;
      const productId = cell(row, 'product_id');
      if (!hasId(productId)) {
        errors.push({ row: line, message: 'Invalid product_id' });
        continue;
      }
      const list = groups.get(productId) ?? [];
      list.push({ row, line });
      groups.set(productId, list);
    }

    let updated = 0;
    for (const [productId, entries] of groups) {
      const product = await StoreProductModel.findOne({ _id: productId, partnerId }).lean();
      if (!product) {
        for (const entry of entries) errors.push({ row: entry.line, message: 'Listing not found' });
        continue;
      }
      const fields = {};
      const variants = (product.variants ?? []).map((variant) => ({
        ...variant,
        price: Number(variant.price) || 0,
        compareAtPrice: Number(variant.compareAtPrice) || 0,
        stock: Number(variant.stock) || 0,
      }));
      let changed = false;
      for (const entry of entries) {
        const { row, line } = entry;
        const variantId = cell(row, 'variant_id');
        const price = Number(cell(row, 'price'));
        const compareAt = Number(cell(row, 'compare_at_price')) || 0;
        const stock = Number(cell(row, 'stock'));
        const thresholdRaw = cell(row, 'low_stock_threshold');
        const status = cell(row, 'status');
        if (!Number.isFinite(price) || price <= 0) {
          errors.push({ row: line, message: 'Price must be above zero' });
          continue;
        }
        if (!Number.isFinite(compareAt) || compareAt < 0 || (compareAt > 0 && compareAt <= price)) {
          errors.push({ row: line, message: 'Compare-at price must be zero or above the selling price' });
          continue;
        }
        if (!Number.isFinite(stock) || stock < 0) {
          errors.push({ row: line, message: 'Stock must be zero or more' });
          continue;
        }
        if (status && !['draft', 'published', 'paused'].includes(status)) {
          errors.push({ row: line, message: 'Status must be draft, published or paused' });
          continue;
        }
        let thresholdValue = null;
        if (thresholdRaw !== '') {
          const threshold = Math.floor(Number(thresholdRaw));
          if (!Number.isFinite(threshold) || threshold < 0) {
            errors.push({ row: line, message: 'low_stock_threshold must be zero or more' });
            continue;
          }
          thresholdValue = threshold;
        }
        if (variants.length > 0) {
          if (!variantId) {
            errors.push({ row: line, message: 'variant_id is required for this listing' });
            continue;
          }
          const variant = variants.find((entryVariant) => String(entryVariant.id) === variantId);
          if (!variant) {
            errors.push({ row: line, message: `Unknown variant_id ${variantId}` });
            continue;
          }
          variant.price = money(price);
          variant.compareAtPrice = money(compareAt);
          variant.stock = Math.floor(stock);
        } else {
          if (variantId) {
            errors.push({ row: line, message: 'This listing has no variants' });
            continue;
          }
          fields.retailPrice = money(price);
          fields.compareAtPrice = money(compareAt);
          fields.stock = Math.floor(stock);
        }
        if (thresholdValue !== null) fields.lowStockThreshold = thresholdValue;
        if (status) fields.status = status;
        changed = true;
        updated += 1;
      }
      if (!changed) continue;
      if (variants.length > 0) {
        fields.variants = variants;
        fields.retailPrice = Math.min(...variants.map((variant) => variant.price));
        fields.compareAtPrice = Math.max(...variants.map((variant) => variant.compareAtPrice));
        fields.stock = variants.reduce((sum, variant) => sum + variant.stock, 0);
      }
      const nextStock = Number(fields.stock ?? product.stock) || 0;
      const nextThreshold = Number(fields.lowStockThreshold ?? product.lowStockThreshold) || 0;
      if (fields.status === 'published' && nextStock <= 0) {
        errors.push({ row: 0, message: `${product.name} cannot be published with zero stock` });
        delete fields.status;
      }
      if (nextThreshold > 0 && nextStock > nextThreshold) fields.lowStockNotifiedAt = null;
      await StoreProductModel.updateOne({ _id: productId, partnerId }, { $set: fields });
      await refreshStoreInStock(product.storeId).catch(() => null);
    }
    return {
      updated,
      total: Math.max(rows.length - 1, 0),
      errors: errors.slice(0, 100),
    };
  }

  async listMyProducts(partnerId) {
    const [products, metrics] = await Promise.all([
      StoreProductModel.find({ partnerId })
        .sort({ status: 1, createdAt: -1 })
        .lean(),
      new StoreAnalyticsRepository().productMetrics(partnerId).catch(() => new Map()),
    ]);
    return products.map((product) => ({
      ...publicProduct(product),
      views: metrics.get(String(product._id))?.views ?? 0,
      revenue: metrics.get(String(product._id))?.revenue ?? 0,
      paidUnits: metrics.get(String(product._id))?.paidUnits ?? 0,
      createdAt: product.createdAt,
      updatedAt: product.updatedAt,
    }));
  }

  async updateProduct(partnerId, productId, body = {}) {
    if (!hasId(productId)) throw new ValidationException('Invalid store product');
    const product = await StoreProductModel.findOne({ _id: productId, partnerId });
    if (!product) throw new NotFoundException('Store product not found');

    const fields = {};
    if (body.retailPrice !== undefined) {
      const price = Number(body.retailPrice);
      if (!Number.isFinite(price) || price <= 0) {
        throw new ValidationException('Retail price must be greater than zero');
      }
      fields.retailPrice = money(price);
    }
    if (body.compareAtPrice !== undefined) {
      const compareAt = Number(body.compareAtPrice);
      if (!Number.isFinite(compareAt) || compareAt < 0) {
        throw new ValidationException('Compare-at price must be zero or more');
      }
      fields.compareAtPrice = money(compareAt);
    }
    if (body.optionName !== undefined) {
      fields.optionName = text(body.optionName, 40);
    }
    if (body.optionName2 !== undefined) {
      fields.optionName2 = text(body.optionName2, 40);
    }
    if (body.variants !== undefined) {
      const rows = Array.isArray(body.variants) ? body.variants : [];
      if (rows.length === 0) {
        fields.variants = [];
        fields.optionName = '';
        fields.optionName2 = '';
      } else {
        if (rows.length > 50) throw new ValidationException('Too many option values');
        if (body.stock !== undefined || body.retailPrice !== undefined) {
          throw new ValidationException('Price and stock are managed by the option values');
        }
        const optionName = text(body.optionName ?? product.optionName, 40);
        const optionName2 = text(body.optionName2 ?? product.optionName2, 40);
        if (!optionName) throw new ValidationException('Name the option (for example Size or Shade)');
        if (optionName2 && optionName2.toLowerCase() === optionName.toLowerCase()) {
          throw new ValidationException('Give the second option a different name');
        }
        const combinations = new Set();
        const variants = rows.map((row) => {
          const value = text(row?.value, 60);
          const value2 = text(row?.value2, 60);
          if (!value) throw new ValidationException('Every option value needs a name');
          if (optionName2 && !value2) {
            throw new ValidationException(`Choose a ${optionName2} for ${value}`);
          }
          if (!optionName2 && value2) {
            throw new ValidationException('Add a second option name before using two values');
          }
          const key = `${value.toLowerCase()}::${value2.toLowerCase()}`;
          if (combinations.has(key)) {
            throw new ValidationException(`Duplicate option combination: ${[value, value2].filter(Boolean).join(' / ')}`);
          }
          combinations.add(key);
          const price = Number(row?.price);
          if (!Number.isFinite(price) || price <= 0) {
            throw new ValidationException(`Set a price for ${[value, value2].filter(Boolean).join(' / ')}`);
          }
          const compareAt = Number(row?.compareAtPrice) || 0;
          if (compareAt > 0 && compareAt <= price) {
            throw new ValidationException(`Compare-at price for ${value} must be higher than its selling price`);
          }
          const stock = Math.max(Math.floor(Number(row?.stock) || 0), 0);
          const id = text(row?.id, 80) || `v_${crypto.randomBytes(6).toString('hex')}`;
          const existingVariant = (product.variants ?? []).find((variant) => String(variant.id) === id);
          const media = (Array.isArray(row?.media) ? row.media : []).slice(0, 3).map((item, index) => {
            const url = text(item?.url, 1000);
            if (!url) throw new ValidationException(`Add a valid media URL for ${value}`);
            const type = item?.type === 'video' ? 'video' : 'image';
            const numberOrNull = (entry) => {
              if (entry === null || entry === undefined || entry === '') return null;
              const numeric = Number(entry);
              return Number.isFinite(numeric) ? numeric : null;
            };
            return {
              type,
              url,
              thumbnailUrl: text(item?.thumbnailUrl, 1000),
              width: numberOrNull(item?.width),
              height: numberOrNull(item?.height),
              duration: numberOrNull(item?.duration),
              order: index,
            };
          });
          return {
            id,
            value,
            value2,
            price: money(price),
            compareAtPrice: money(compareAt),
            stock,
            soldCount: Math.max(Math.floor(Number(existingVariant?.soldCount) || 0), 0),
            media,
          };
        });
        const ids = new Set(variants.map((variant) => variant.id));
        if (ids.size !== variants.length) throw new ValidationException('Option values need unique ids');
        fields.variants = variants;
        fields.optionName = optionName;
        fields.optionName2 = optionName2;
        fields.retailPrice = Math.min(...variants.map((variant) => variant.price));
        fields.compareAtPrice = Math.max(...variants.map((variant) => variant.compareAtPrice));
        fields.stock = variants.reduce((sum, variant) => sum + variant.stock, 0);
      }
    }
    if (body.stock !== undefined) {
      if (Array.isArray(product.variants) && product.variants.length > 0) {
        throw new ValidationException('Update stock on each option value');
      }
      if (product.supplierType !== 'partner') {
        throw new ValidationException('Stock for MarketSpase-owned listings is managed by stock receipts');
      }
      fields.stock = Math.max(Math.floor(Number(body.stock) || 0), 0);
    }
    if (body.lowStockThreshold !== undefined) {
      fields.lowStockThreshold = Math.max(Math.floor(Number(body.lowStockThreshold) || 0), 0);
    }
    if (body.status !== undefined) {
      if (!['draft', 'published', 'paused'].includes(body.status)) {
        throw new ValidationException('Invalid listing status');
      }
      if (body.status === 'published' && Number(fields.stock ?? product.stock) <= 0) {
        throw new ConflictException('Add stock before publishing this listing');
      }
      fields.status = body.status;
    }
    const nextRetail = Number(fields.retailPrice ?? product.retailPrice) || 0;
    const nextCompareAt = Number(fields.compareAtPrice ?? product.compareAtPrice) || 0;
    if (nextCompareAt > 0 && nextCompareAt <= nextRetail) {
      throw new ValidationException('Compare-at price must be higher than the selling price');
    }
    if (body.stock !== undefined || body.variants !== undefined || body.lowStockThreshold !== undefined) {
      const nextStockValue = Number(fields.stock ?? product.stock) || 0;
      const nextThreshold = Number(fields.lowStockThreshold ?? product.lowStockThreshold) || 0;
      if (nextThreshold > 0 && nextStockValue > nextThreshold) {
        fields.lowStockNotifiedAt = null;
      }
    }

    const wantsLive = body.status === 'published' || body.retailPrice !== undefined || body.variants !== undefined;
    if (wantsLive && product.supplierType === 'partner' && product.productId) {
      const catalog = await ProductModel.findById(product.productId)
        .select('status approvalStatus pricing supplierPricing retailPrice')
        .lean()
        .catch(() => null);
      if (!catalog || catalog.status !== 'active'
        || (catalog.approvalStatus && catalog.approvalStatus !== 'approved')) {
        throw new ConflictException('This product is no longer approved for resale');
      }
      const floor = Number(catalog.pricing?.minimumRetailPrice)
        || Number(catalog.supplierPricing?.minimumRetailPrice)
        || Number(catalog.retailPrice)
        || 0;
      const nextRetail = Number(fields.retailPrice ?? product.retailPrice) || 0;
      if (floor > 0 && nextRetail < floor) {
        throw new ValidationException(`Retail price must be at least ₦${floor.toLocaleString()}`);
      }
    }

    if (Object.keys(fields).length === 0) {
      throw new ValidationException('Nothing to update');
    }
    const updated = await StoreProductModel.findByIdAndUpdate(
      product._id,
      { $set: fields },
      { new: true },
    ).lean();
    await refreshStoreInStock(product.storeId).catch(() => null);
    return publicProduct(updated);
  }

  /** Remove a dead drop-ship listing without touching anyone's inventory. */
  async deleteProduct(partnerId, productId) {
    if (!hasId(productId)) throw new ValidationException('Invalid store product');
    const product = await StoreProductModel.findOne({ _id: productId, partnerId }).lean();
    if (!product) throw new NotFoundException('Store product not found');
    if (product.supplierType !== 'partner') {
      throw new ValidationException('MarketSpase-owned listings cannot be deleted; pause the listing instead');
    }
    const activeOrder = await StoreOrderModel.exists({
      'items.storeProductId': product._id,
      status: { $nin: ['delivered', 'cancelled', 'refunded'] },
    });
    if (activeOrder) {
      throw new ConflictException('This listing has an active store order and cannot be removed yet');
    }
    await StoreProductModel.deleteOne({ _id: product._id });
    await refreshStoreInStock(product.storeId).catch(() => null);
    return { id: String(product._id) };
  }

  /**
   * Add an approved partner-supplied product to the signed-in partner's
   * store. The supplier ships directly; no wholesale stock purchase is
   * required. Retail price must clear the supplier pricing floor.
   */
  async createPartnerListing(partnerId, body = {}) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    if (!hasId(body.productId)) throw new ValidationException('Choose a product to add');
    const store = await this.ensureStore(partnerId);
    const product = await ProductModel.findOne({
      _id: body.productId,
      supplierType: 'partner',
      approvalStatus: 'approved',
      status: 'active',
      fulfilmentMode: 'supplier_drop_ship',
    }).lean();
    if (!product) throw new NotFoundException('Approved partner product not found');
    const supplier = product.supplierId
      ? await PartnersModel.findById(product.supplierId)
        .select('accountState kycStatus suspendedAt')
        .lean()
      : null;
    if (!supplier || !canSupply(supplier)) {
      throw new NotFoundException('Approved partner product not found');
    }
    const existing = await StoreProductModel.findOne({
      storeId: store._id,
      productId: product._id,
    }).lean();
    if (existing) {
      throw new ConflictException('This product is already in your store');
    }
    const floor = Number(product.pricing?.minimumRetailPrice)
      || Number(product.supplierPricing?.minimumRetailPrice)
      || Number(product.retailPrice)
      || 0;
    const retailPrice = money(body.retailPrice ?? product.retailPrice);
    if (retailPrice <= 0) throw new ValidationException('Set a retail price for this product');
    if (floor > 0 && retailPrice < floor) {
      throw new ValidationException(`Retail price must be at least ₦${floor.toLocaleString()}`);
    }
    const stock = body.stock === undefined
      ? (Number.isFinite(Number(product.stock)) ? Math.max(Number(product.stock), 0) : 100)
      : Math.max(Number(body.stock) || 0, 0);
    const listing = await StoreProductModel.create({
      storeId: store._id,
      partnerId,
      productId: product._id,
      supplierType: 'partner',
      supplierId: product.supplierId,
      supplierName: product.supplierName ?? '',
      supplierNetPrice: Number(product.supplierNetPrice) || 0,
      grossWholesalePrice: Number(product.price) || 0,
      platformMargin: Number(product.platformMargin) || 0,
      fulfilmentMode: 'supplier_drop_ship',
      name: product.name,
      image: product.img ?? '',
      images: product.gallery ?? [],
      media: product.media ?? [],
      category: product.category ?? 'Essentials',
      shortDesc: product.shortDesc ?? '',
      description: product.desc ?? '',
      retailPrice,
      stock,
      status: store.autoPublish === true && stock > 0 ? 'published' : 'draft',
    });
    await refreshStoreInStock(store._id).catch(() => null);
    return publicProduct(listing.toObject());
  }

  async listReceipts(partnerId) {
    const carts = await CartModel.find({
      partner: partnerId,
      orderStatus: 'Fulfilled',
      'products.saleMode': 'resale',
    })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean();

    const productIds = [...new Set(
      carts.flatMap((cart) => (cart.products ?? [])
        .filter((item) => item.saleMode === 'resale')
        .map((item) => String(item.product))),
    )];
    const products = productIds.length
      ? await ProductModel.find({ _id: { $in: productIds } }).select('name img').lean()
      : [];
    const names = new Map(products.map((product) => [String(product._id), product]));

    return carts.map((cart) => ({
      id: String(cart._id),
      orderNumber: cart.orderNumber ?? String(cart._id).slice(-6).toUpperCase(),
      orderStatus: cart.orderStatus,
      totalCost: Number(cart.totalCost) || 0,
      createdAt: cart.createdAt,
      receivedAt: cart.storeReceivedAt ?? null,
      items: (cart.products ?? [])
        .filter((item) => item.saleMode === 'resale')
        .map((item) => {
          const product = names.get(String(item.product));
          return {
            productId: String(item.product),
            name: product?.name ?? 'Product',
            image: product?.img ?? '',
            quantity: Number(item.quantity) || 0,
            partnerPrice: Number(item.price) || 0,
            suggestedRetail: Number(item.retailPrice) || 0,
          };
        }),
    }));
  }

  async confirmReceipt(partnerId, orderId) {
    if (!hasId(orderId)) throw new ValidationException('Invalid order');
    const store = await this.ensureStore(partnerId);

    return runInTransaction(async (session) => {
      const opts = session ? { session } : {};
      const cart = await CartModel.findOneAndUpdate(
        {
          _id: orderId,
          partner: partnerId,
          orderStatus: 'Fulfilled',
          storeReceivedAt: null,
        },
        { $set: { storeReceivedAt: new Date() } },
        { new: true, ...opts },
      ).lean();
      if (!cart) {
        throw new ConflictException('This order is not ready to receive, or it was already confirmed');
      }

      const resaleItems = (cart.products ?? []).filter((item) => item.saleMode === 'resale');
      if (resaleItems.length === 0) {
        throw new ValidationException('This order has no resale items');
      }

      const productIds = [...new Set(resaleItems.map((item) => String(item.product)))];
      const products = await ProductModel.find({ _id: { $in: productIds } })
        .select('name img gallery media category shortDesc desc retailPrice price')
        .lean();
      const productMap = new Map(products.map((product) => [String(product._id), product]));

      const listings = [];
      let credited = 0;

      for (const item of resaleItems) {
        const quantity = Math.max(Number(item.quantity) || 0, 0);
        if (quantity <= 0) continue;
        const product = productMap.get(String(item.product));
        const productId = item.product;

        await StoreInventoryModel.findOneAndUpdate(
          { partnerId, productId },
          { $inc: { quantity } },
          { upsert: true, new: true, ...opts },
        );
        const listing = await StoreProductModel.findOneAndUpdate(
          { storeId: store._id, productId },
          {
            $inc: { stock: quantity },
            $setOnInsert: {
              storeId: store._id,
              partnerId,
              productId,
              name: product?.name ?? 'Product',
              image: product?.img ?? '',
              images: product?.gallery ?? [],
              media: product?.media ?? [],
              category: product?.category ?? 'Essentials',
              shortDesc: product?.shortDesc ?? '',
              description: product?.desc ?? '',
              retailPrice: money(item.retailPrice || product?.retailPrice || product?.price || 0),
              status: store.autoPublish === true ? 'published' : 'draft',
            },
          },
          { upsert: true, new: true, ...opts },
        ).lean();
        await StoreStockLedgerModel.create(
          [{
            partnerId,
            productId,
            quantity,
            type: 'wholesale_receipt',
            reference: cart.orderNumber ?? String(cart._id),
            note: 'Store stock credited from received wholesale order',
          }],
          opts,
        );
        listings.push(publicProduct(listing));
        credited += quantity;
      }

      await refreshStoreInStock(store._id, { session: session ?? undefined }).catch(() => null);

      return {
        orderNumber: cart.orderNumber ?? String(cart._id),
        credited,
        listings,
      };
    });
  }

  async listPublicStores({ q, state, city, limit = 30, cursor = null } = {}) {
    const size = Math.min(Math.max(Number(limit) || 30, 1), 50);
    const match = { status: 'published', paused: { $ne: true } };
    const buyerState = text(state, 120).toLowerCase();
    const buyerCity = text(city, 120).toLowerCase();
    const query = text(q, 120);
    if (query) {
      const regex = new RegExp(escapeRegex(query), 'i');
      match.$or = [{ name: regex }, { slug: regex }, { tagline: regex }];
    }
    const after = decodeStoreCursor(cursor);
    if (after) {
      match.$and = [{
        $or: [
          { updatedAt: { $lt: after.at } },
          { updatedAt: after.at, _id: { $lt: after.id } },
        ],
      }];
    }

    const rows = await StoreModel.aggregate([
      { $match: match },
      {
        $lookup: {
          from: PartnersModel.collection.name,
          let: { ownerId: '$partnerId' },
          pipeline: [
            { $match: { $expr: { $eq: ['$_id', '$$ownerId'] } } },
            { $project: { accountState: 1, kycStatus: 1, suspendedAt: 1 } },
          ],
          as: 'owner',
        },
      },
      {
        $match: {
          'owner.0': { $exists: true },
          $expr: {
            $and: [
              { $eq: [{ $ifNull: [{ $arrayElemAt: ['$owner.suspendedAt', 0] }, null] }, null] },
              {
                $or: [
                  { $eq: [{ $arrayElemAt: ['$owner.kycStatus', 0] }, 'verified'] },
                  {
                    $and: [
                      { $eq: [{ $ifNull: [{ $arrayElemAt: ['$owner.kycStatus', 0] }, null] }, null] },
                      {
                        $ne: [
                          { $ifNull: [{ $arrayElemAt: ['$owner.accountState', 0] }, 'partner'] },
                          'member',
                        ],
                      },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
      {
        $lookup: {
          from: StoreProductModel.collection.name,
          let: { storeId: '$_id' },
          pipeline: [
            {
              $match: {
                $expr: { $eq: ['$storeId', '$$storeId'] },
                status: 'published',
                stock: { $gt: 0 },
              },
            },
            {
              $group: {
                _id: null,
                productCount: { $sum: 1 },
                categories: { $addToSet: '$category' },
              },
            },
          ],
          as: 'catalog',
        },
      },
      { $match: { 'catalog.0': { $exists: true } } },
      {
        $addFields: {
          proximityScore: {
            $add: [
              ...(buyerState ? [{
                $cond: [
                  { $eq: [{ $toLower: { $ifNull: ['$location.state', ''] } }, buyerState] },
                  2,
                  0,
                ],
              }] : []),
              ...(buyerCity ? [{
                $cond: [
                  { $eq: [{ $toLower: { $ifNull: ['$location.city', ''] } }, buyerCity] },
                  1,
                  0,
                ],
              }] : []),
              0,
            ],
          },
        },
      },
      { $sort: { proximityScore: -1, updatedAt: -1, _id: -1 } },
      { $limit: size + 1 },
    ]);

    const hasMore = rows.length > size;
    const page = hasMore ? rows.slice(0, size) : rows;
    const data = page.map((store) => {
      const stat = store.catalog?.[0] ?? {};
      return publicStore(store, stat.productCount ?? 0, stat.categories ?? []);
    });
    const last = page[page.length - 1];

    return {
      data,
      meta: {
        count: data.length,
        limit: size,
        hasMore,
        nextCursor: hasMore && last ? encodeStoreCursor(last.updatedAt, last._id) : null,
        next_action: hasMore ? 'load_more' : null,
      },
    };
  }

  async getPublicStore(slug) {
    const clean = text(slug, 80).toLowerCase();
    if (!clean) throw new NotFoundException('Store not found');
    let store = await StoreModel.findOne({ slug: clean, status: 'published' }).lean();
    if (!store) {
      // Username alias: older shared links used the partner username. Resolve
      // it to the immutable store slug without breaking the link.
      const partner = await PartnersModel.findOne({ username: clean }).select('_id').lean().catch(() => null);
      if (partner) {
        store = await StoreModel.findOne({ partnerId: partner._id, status: 'published' }).lean();
      }
    }
    if (!store) throw new NotFoundException('Store not found');
    const [products, partner] = await Promise.all([
      StoreProductModel.find({
        storeId: store._id,
        status: 'published',
      }).sort({ createdAt: -1 }).limit(200).lean(),
      PartnersModel.findById(store.partnerId)
        .select([
          'username', 'headline', 'subHeadline', 'heroBadge', 'businessTagline',
          'aboutStory', 'achievements', 'inviteNote', 'opportunityPoints',
          'videoTestimonialUrl', 'displayPhone', 'displayEmail', 'locationDisplay',
          'whatsappCtaText', 'testimonial', 'jobTitle', 'bio',
          'whatsappGroupLink', 'whatsappChatLink', 'accountState', 'kycStatus', 'suspendedAt',
        ].join(' '))
        .lean()
        .catch(() => null),
    ]);
    if (!partner || !canRunStore(partner)) {
      throw new NotFoundException('Store not found');
    }
    const productIds = [...new Set(products.map((product) => String(product.productId)))];
    const catalogProducts = productIds.length
      ? await ProductModel.find({ _id: { $in: productIds } })
        .select('media img gallery status approvalStatus supplierType supplierId')
        .lean()
        .catch(() => [])
      : [];
    const supplierIds = await activeSupplierIds(catalogProducts);
    const catalogMap = new Map(catalogProducts.map((product) => [String(product._id), product]));
    const visibleProducts = products.filter((product) => {
      const catalog = catalogMap.get(String(product.productId));
      if (!catalog) return true;
      if (['draft', 'inactive', 'archived'].includes(catalog.status)) return false;
      if (catalog.approvalStatus && catalog.approvalStatus !== 'approved') return false;
      return visibleBySupplier(catalog, supplierIds);
    });
    const publicProps = publicStore(
      store,
      visibleProducts.length,
      [...new Set(visibleProducts.map((product) => product.category).filter(Boolean))],
    );
    return {
      store: {
        ...publicProps,
        marketing: partner ? {
          username: partner.username ?? '',
          name: publicProps.name,
          heroBadge: partner.heroBadge ?? '',
          headline: partner.headline ?? '',
          subHeadline: partner.subHeadline ?? '',
          businessTagline: partner.businessTagline ?? '',
          jobTitle: partner.jobTitle ?? '',
          bio: partner.bio ?? '',
          aboutStory: partner.aboutStory ?? '',
          achievements: partner.achievements ?? '',
          locationDisplay: partner.locationDisplay ?? '',
          opportunityPoints: Array.isArray(partner.opportunityPoints)
            ? partner.opportunityPoints.filter((value) => String(value ?? '').trim()).slice(0, 8)
            : [],
          inviteNote: partner.inviteNote ?? '',
          testimonial: partner.testimonial ?? '',
          videoTestimonialUrl: partner.videoTestimonialUrl ?? '',
          whatsappCtaText: partner.whatsappCtaText ?? '',
          whatsappChatLink: partner.whatsappChatLink ?? '',
          displayPhone: partner.displayPhone ?? '',
          displayEmail: partner.displayEmail ?? '',
        } : null,
      },
      products: visibleProducts.map((product) => publicProduct(
        mergeCatalogMedia(product, catalogMap.get(String(product.productId))),
      )),
    };
  }

  async resolvePublicSlug(handle) {
    const clean = text(handle, 80).toLowerCase();
    if (!clean) throw new NotFoundException('Store not found');
    const bySlug = await StoreModel.findOne({ slug: clean, status: 'published' }).select('slug').lean();
    if (bySlug) return { slug: bySlug.slug, canonical: true };
    const partner = await PartnersModel.findOne({ username: clean }).select('_id').lean().catch(() => null);
    if (partner) {
      const store = await StoreModel.findOne({ partnerId: partner._id, status: 'published' })
        .select('slug')
        .lean();
      if (store) return { slug: store.slug, canonical: false };
    }
    throw new NotFoundException('Store not found');
  }

  async getPublicProduct(slug, productId) {
    if (!hasId(productId)) throw new NotFoundException('Product not found');
    const clean = text(slug, 80).toLowerCase();
    let store = await StoreModel.findOne({ slug: clean, status: 'published' }).lean();
    if (!store) {
      const partner = await PartnersModel.findOne({ username: clean }).select('_id').lean().catch(() => null);
      if (partner) {
        store = await StoreModel.findOne({ partnerId: partner._id, status: 'published' }).lean();
      }
    }
    if (!store) throw new NotFoundException('Store not found');
    const owner = await PartnersModel.findById(store.partnerId)
      .select('accountState kycStatus suspendedAt')
      .lean()
      .catch(() => null);
    if (!owner || !canRunStore(owner)) throw new NotFoundException('Store not found');
    const product = await StoreProductModel.findOne({
      _id: productId,
      storeId: store._id,
      status: 'published',
    }).lean();
    if (!product) throw new NotFoundException('Product not found');
    const catalogProduct = product.productId
      ? await ProductModel.findById(product.productId)
        .select('media img gallery status approvalStatus supplierType supplierId')
        .lean()
        .catch(() => null)
      : null;
    if (catalogProduct && ['draft', 'inactive', 'archived'].includes(catalogProduct.status)) {
      throw new NotFoundException('Product not found');
    }
    if (catalogProduct && catalogProduct.approvalStatus && catalogProduct.approvalStatus !== 'approved') {
      throw new NotFoundException('Product not found');
    }
    if (catalogProduct?.supplierType === 'partner') {
      const supplier = catalogProduct.supplierId
        ? await PartnersModel.findById(catalogProduct.supplierId)
          .select('accountState kycStatus suspendedAt')
          .lean()
          .catch(() => null)
        : null;
      if (!supplier || !canSupply(supplier)) {
        throw new NotFoundException('Product not found');
      }
    }
    return {
      store: publicStore(store, 0, []),
      product: publicProduct(mergeCatalogMedia(product, catalogProduct)),
    };
  }
}
