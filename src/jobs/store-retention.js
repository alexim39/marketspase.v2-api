import { StoreModel, StoreOrderModel, StoreProductModel, StoreCustomerLeadModel, StoreReviewModel } from '../modules/stores/infrastructure/Store.models.js';
import { storeOrderTrackingUrl, storePublicUrl } from '../modules/stores/domain/StoreOrderAccess.js';
import { sendEmail } from '../services/emailService.js';
import { notifyLowStock } from '../modules/notifications/application/CommerceNotifications.js';

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const WEEK = 7 * DAY;
const LIMIT = 200;

const escapeHtml = (value) => String(value ?? '')
  .replaceAll('&', '&amp;')
  .replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;')
  .replaceAll('"', '&quot;');

const storeLink = (store) => (
  `${storePublicUrl()}/${encodeURIComponent(String(store.slug ?? ''))}?ref=recovery`
);

const loadStores = async (stores, partnerIds) => {
  const ids = [...new Set(partnerIds.map(String).filter(Boolean))];
  if (ids.length === 0) return new Map();
  const rows = await stores.find({ partnerId: { $in: ids } }).lean();
  return new Map(rows.map((store) => [String(store.partnerId), store]));
};

/**
 * Email customers who started checkout but did not pay. Each checkout can
 * trigger at most one email, gated by the store's delay and consent flag.
 */
export async function runCheckoutRecoveryJob(deps = {}) {
  const now = deps.now ?? new Date();
  const leads = deps.leads ?? StoreCustomerLeadModel;
  const stores = deps.stores ?? StoreModel;
  const mail = deps.mail ?? sendEmail;
  const since = new Date(now.getTime() - 7 * DAY);
  const cutoff = new Date(now.getTime() - HOUR);
  const result = { checked: 0, sent: 0, skipped: 0, failed: 0 };

  try {
    const rows = await leads.find({
      consentToContact: true,
      email: { $nin: ['', null] },
      lastCheckoutAt: { $gte: since, $lte: cutoff },
      $expr: {
        $and: [
          { $gt: ['$checkoutCount', '$paidOrders'] },
          {
            $or: [
              { $eq: [{ $ifNull: ['$recoverySentFor', null] }, null] },
              { $gt: ['$lastCheckoutAt', '$recoverySentFor'] },
            ],
          },
          {
            $or: [
              { $eq: [{ $ifNull: ['$lastPaidAt', null] }, null] },
              { $gt: ['$lastCheckoutAt', '$lastPaidAt'] },
            ],
          },
        ],
      },
    }).sort({ lastCheckoutAt: 1 }).limit(LIMIT).lean();

    const storeMap = await loadStores(
      stores,
      rows.map((row) => String(row.partnerId ?? '')),
    );

    for (const lead of rows) {
      result.checked += 1;
      const store = storeMap.get(String(lead.partnerId));
      if (!store || store.status !== 'published' || store.paused === true
        || store.recoveryEnabled === false) {
        result.skipped += 1;
        continue;
      }
      const delayHours = Math.min(Math.max(Number(store.recoveryDelayHours) || 2, 1), 168);
      if (new Date(lead.lastCheckoutAt).getTime() > now.getTime() - delayHours * HOUR) {
        result.skipped += 1;
        continue;
      }
      const name = String(lead.name ?? '').trim() || 'there';
      const storeName = store.name || store.slug;
      const url = storeLink(store);
      const receipt = await mail(
        lead.email,
        `Still thinking it over? Your cart at ${storeName}`,
        `<p>Hi ${escapeHtml(name)},</p>
         <p>You started checkout at <strong>${escapeHtml(storeName)}</strong> but the order was not completed.</p>
         <p>Your store is still open, and checkout takes only a moment.</p>
         <p><a href="${escapeHtml(url)}">Return to ${escapeHtml(storeName)}</a></p>
         <p style="color:#667085;font-size:12px">You are receiving this because you opted in to store updates. Reply to the store to opt out.</p>`,
        {
          title: 'Your cart is waiting',
          actionUrl: url,
          actionLabel: `Return to ${storeName}`,
        },
      ).catch(() => ({ sent: false }));
      if (receipt?.sent !== true) {
        result.skipped += 1;
        continue;
      }
      await leads.updateOne(
        { _id: lead._id, recoverySentFor: lead.recoverySentFor ?? null },
        {
          $set: {
            recoverySentFor: lead.lastCheckoutAt,
            recoverySentAt: now,
          },
        },
      ).catch(() => null);
      result.sent += 1;
    }
  } catch (error) {
    result.failed += 1;
    result.error = error?.message ?? String(error);
  }
  return result;
}

/** Ask buyers for a review once the delivery window has matured. */
export async function runReviewRequestJob(deps = {}) {
  const now = deps.now ?? new Date();
  const orders = deps.orders ?? StoreOrderModel;
  const stores = deps.stores ?? StoreModel;
  const reviews = deps.reviews ?? StoreReviewModel;
  const mail = deps.mail ?? sendEmail;
  const result = { checked: 0, sent: 0, skipped: 0, failed: 0 };

  try {
    const rows = await orders.find({
      status: 'delivered',
      'payment.status': 'paid',
      reviewRequestSentAt: null,
      deliveredAt: { $lte: new Date(now.getTime() - DAY) },
      'customer.email': { $nin: ['', null] },
    }).sort({ deliveredAt: 1 }).limit(LIMIT).lean();

    const storeMap = await loadStores(
      stores,
      rows.map((row) => String(row.partnerId ?? '')),
    );

    for (const order of rows) {
      result.checked += 1;
      const store = storeMap.get(String(order.partnerId));
      if (!store || store.reviewRequestEnabled === false) {
        result.skipped += 1;
        continue;
      }
      const delayDays = Math.min(Math.max(Number(store.reviewRequestDelayDays) || 3, 1), 30);
      if (new Date(order.deliveredAt).getTime() > now.getTime() - delayDays * DAY) {
        result.skipped += 1;
        continue;
      }
      const reviewed = await reviews.exists({ orderId: order._id }).catch(() => null);
      if (reviewed) {
        result.skipped += 1;
        continue;
      }
      const storeName = store.name || store.slug;
      const url = storeOrderTrackingUrl(order);
      const items = (order.items ?? []).map((item) => escapeHtml(item.name)).slice(0, 4).join(', ');
      const receipt = await mail(
        order.customer.email,
        `How was your order from ${storeName}?`,
        `<p>Hi ${escapeHtml(order.customer?.name ?? 'there')},</p>
         <p>Your order <strong>${escapeHtml(order.orderNumber)}</strong> from
           <strong>${escapeHtml(storeName)}</strong> was delivered.</p>
         ${items ? `<p>Items: ${items}</p>` : ''}
         <p>Leave a verified review — it helps other shoppers and helps the store improve.</p>
         <p><a href="${escapeHtml(url)}">View your order and leave a review</a></p>`,
        {
          title: 'How did we do?',
          actionUrl: url,
          actionLabel: 'View order and review',
        },
      ).catch(() => ({ sent: false }));
      if (receipt?.sent !== true) {
        result.skipped += 1;
        continue;
      }
      await orders.updateOne(
        { _id: order._id, reviewRequestSentAt: null },
        { $set: { reviewRequestSentAt: now } },
      ).catch(() => null);
      result.sent += 1;
    }
  } catch (error) {
    result.failed += 1;
    result.error = error?.message ?? String(error);
  }
  return result;
}

/** Tell partners when a listing or option is running low. */
export async function runLowStockJob(deps = {}) {
  const now = deps.now ?? new Date();
  const products = deps.products ?? StoreProductModel;
  const stores = deps.stores ?? StoreModel;
  const notify = deps.notify ?? notifyLowStock;
  const result = { checked: 0, notified: 0, skipped: 0, failed: 0 };

  try {
    const rows = await products.find({
      status: 'published',
      stock: { $gt: 0 },
      $expr: {
        $and: [
          { $gt: [{ $ifNull: ['$lowStockThreshold', 5] }, 0] },
          { $lte: ['$stock', { $ifNull: ['$lowStockThreshold', 5] }] },
        ],
      },
      $or: [
        { lowStockNotifiedAt: null },
        { lowStockNotifiedAt: { $lte: new Date(now.getTime() - WEEK) } },
      ],
    }).limit(LIMIT).lean();

    const storeMap = await loadStores(
      stores,
      rows.map((row) => String(row.partnerId ?? '')),
    );

    for (const product of rows) {
      result.checked += 1;
      const store = storeMap.get(String(product.partnerId));
      if (!store || store.lowStockAlertsEnabled === false) {
        result.skipped += 1;
        continue;
      }
      const threshold = Math.max(Number(product.lowStockThreshold) || 5, 0);
      const lowItems = (product.variants ?? []).length > 0
        ? (product.variants ?? [])
          .filter((variant) => Number(variant.stock) <= threshold)
          .map((variant) => ({ label: [variant.value, variant.value2].filter(Boolean).join(' / '), stock: Number(variant.stock) }))
        : [{ label: product.name, stock: Number(product.stock) }];
      if (lowItems.length === 0) {
        result.skipped += 1;
        continue;
      }
      const outcome = await notify({
        partnerId: String(product.partnerId),
        listingId: String(product._id),
        productName: product.name,
        lowItems,
        eventKey: `${Math.floor(now.getTime() / WEEK)}`,
      }).catch(() => ({ status: 'failed' }));
      if (!['notified', 'deduped'].includes(outcome?.status)) {
        result.skipped += 1;
        continue;
      }
      await products.updateOne(
        { _id: product._id },
        { $set: { lowStockNotifiedAt: now } },
      ).catch(() => null);
      result.notified += 1;
    }
  } catch (error) {
    result.failed += 1;
    result.error = error?.message ?? String(error);
  }
  return result;
}
