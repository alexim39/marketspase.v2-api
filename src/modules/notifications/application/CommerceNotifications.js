import { NotifyUseCase } from './NotificationsCenter.usecases.js';
import { MongoStoredNotificationStore } from '../infrastructure/StoredNotifications.mongo.repository.js';

const naira = (value) => `\u20a6${Number(value ?? 0).toLocaleString('en-NG')}`;
const clean = (value, max = 500) => String(value ?? '').trim().slice(0, max);

/** Best-effort system notification. Never throws into a money path. */
const notify = async (input, deps = {}) => {
  const recipientId = String(input?.recipientId ?? '').trim();
  if (!recipientId) return { status: 'skipped', reason: 'no-recipient' };
  try {
    const stored = deps.stored ?? new MongoStoredNotificationStore();
    const row = await new NotifyUseCase({ stored }).execute({
      recipientId,
      category: 'system',
      priority: 'medium',
      icon: 'storefront',
      ...input,
    });
    return { status: row?.deduped ? 'deduped' : 'notified', row };
  } catch (error) {
    return { status: 'failed', error: error?.message ?? String(error) };
  }
};

/** A published store listing was paused because the catalog product changed. */
export const notifyListingPaused = ({
  partnerId, listingId, productName, reason = 'the supplier product changed', eventKey = '',
}, deps = {}) => notify({
  recipientId: partnerId,
  title: `Listing paused: ${clean(productName, 100) || 'product'}`,
  body: `Your store listing was paused because ${clean(reason, 300)}. It can be republished after the product is approved again.`,
  icon: 'pause_circle',
  link: '/dashboard/products/my-store',
  key: eventKey ? `listing-paused:${clean(eventKey, 100)}` : undefined,
  priority: 'high',
}, deps);

/** A listing sold its last unit. */
export const notifyListingStockDepleted = ({
  partnerId, listingId, productName, eventKey = '',
}, deps = {}) => notify({
  recipientId: partnerId,
  title: `Out of stock: ${clean(productName, 100) || 'listing'}`,
  body: 'The last unit on this listing has just been reserved. Add stock and republish so customers can keep ordering.',
  icon: 'inventory_2',
  link: '/dashboard/products/my-store',
  key: eventKey ? `listing-stock-zero:${clean(eventKey, 100)}` : undefined,
  priority: 'high',
}, deps);

/** A listing or option is running low, before it reaches zero. */
export const notifyLowStock = ({
  partnerId, listingId, productName, lowItems = [], eventKey = '',
}, deps = {}) => {
  const summary = lowItems
    .slice(0, 4)
    .map((item) => `${clean(item.label, 80) || 'option'} (${Number(item.stock) || 0} left)`)
    .join(', ');
  return notify({
    recipientId: partnerId,
    title: `Low stock: ${clean(productName, 100) || 'listing'}`,
    body: `${summary || 'An option is running low'}. Add stock before customers are turned away.`,
    icon: 'inventory_2',
    link: '/dashboard/products/my-store',
    key: eventKey
      ? `listing-low-stock:${clean(listingId, 80)}:${clean(eventKey, 40)}`
      : undefined,
    priority: 'medium',
  }, deps);
};

/** A supplier account was suspended, so supplier products are hidden. */
export const notifySupplierSuspended = ({
  supplierId, reason = '', eventKey = '',
}, deps = {}) => notify({
  recipientId: supplierId,
  title: 'Supplier account restricted',
  body: `Your supplier products and store listings are hidden from buyers while the account is suspended${reason ? `: ${clean(reason, 300)}` : '.'} Contact support to restore access.`,
  icon: 'block',
  link: '/dashboard/products/manage',
  key: eventKey ? `supplier-suspended:${clean(eventKey, 100)}` : undefined,
  priority: 'high',
}, deps);

/**
 * Tell resellers when a supplier suspension hides their published listings.
 * Listings are not mutated: they return automatically if the supplier is
 * restored, so this is a visibility notice rather than a pause.
 */
export const notifySupplierListingImpact = async ({
  supplierId, supplierName = '', eventKey = '',
}, deps = {}) => {
  if (!supplierId) return { status: 'skipped', reason: 'no-supplier' };
  try {
    const storeProducts = deps.storeProducts
      ?? (await import('../../stores/infrastructure/Store.models.js')).StoreProductModel;
    const listings = await storeProducts.find({
      supplierId,
      status: 'published',
    }).select('partnerId name productId').lean().catch(() => []);
    const byPartner = new Map();
    for (const listing of listings ?? []) {
      const partnerId = String(listing.partnerId ?? '');
      if (!partnerId || partnerId === String(supplierId)) continue;
      const rows = byPartner.get(partnerId) ?? [];
      rows.push(listing);
      byPartner.set(partnerId, rows);
    }
    let notified = 0;
    for (const [partnerId, rows] of byPartner) {
      const productNames = rows.map((row) => String(row.name ?? '').trim()).filter(Boolean);
      const result = await notify({
        recipientId: partnerId,
        title: 'Supplier listing hidden',
        body: `${rows.length} published listing${rows.length === 1 ? '' : 's'} from supplier `
          + `${clean(supplierName, 80) || 'a suspended partner'} ${rows.length === 1 ? 'is' : 'are'} hidden `
          + `while that supplier account is suspended${productNames.length ? `: ${clean(productNames.slice(0, 3).join(', '), 200)}` : '.'} `
          + 'The listing returns automatically if the supplier is restored.',
        icon: 'visibility_off',
        link: '/dashboard/products/my-store',
        key: `supplier-listing-hidden:${partnerId}:${clean(eventKey || supplierId, 100)}`,
        priority: 'high',
      }, deps);
      if (result.status === 'notified' || result.status === 'deduped') notified += 1;
    }
    return { status: notified > 0 ? 'notified' : 'skipped', notified, listings: listings?.length ?? 0 };
  } catch (error) {
    return { status: 'failed', error: error?.message ?? String(error) };
  }
};

/** A supplier account was restored. */
export const notifySupplierRestored = ({ supplierId, eventKey = '' }, deps = {}) => notify({
  recipientId: supplierId,
  title: 'Supplier access restored',
  body: 'Your supplier account is active again. Review paused listings and republish them when stock and prices are ready.',
  icon: 'verified_user',
  link: '/dashboard/products/manage',
  key: eventKey ? `supplier-restored:${clean(eventKey, 100)}` : undefined,
  priority: 'medium',
}, deps);

/** A product with order history was archived instead of hard-deleted. */
export const notifyProductArchived = ({
  supplierId, productId, productName, eventKey = '',
}, deps = {}) => notify({
  recipientId: supplierId,
  title: `Product archived: ${clean(productName, 100) || 'product'}`,
  body: 'This product was archived because it has order history. Its media and order history were retained for records and buyer protection.',
  icon: 'archive',
  link: '/dashboard/products/manage',
  key: eventKey ? `product-archived:${clean(eventKey, 100)}` : undefined,
  priority: 'medium',
}, deps);

/** Product-order supplier escrow released after the buyer-protection window. */
export const notifyProductEscrowReleased = ({
  recipientId, role = 'supplier', orderId, orderNumber, amount, eventKey = '',
}, deps = {}) => {
  const reference = clean(orderNumber, 80) || 'the order';
  const isSupplier = role !== 'buyer';
  return notify({
    recipientId,
    title: isSupplier
      ? `Supplier payout released: ${reference}`
      : `Buyer protection ended: ${reference}`,
    body: isSupplier
      ? `${naira(amount)} for order ${reference} was released to your wallet after the buyer-protection window.`
      : `The supplier payout for order ${reference} has been released after the buyer-protection window. If something is wrong, contact support.`,
    icon: isSupplier ? 'payments' : 'verified_user',
    link: isSupplier ? '/dashboard/products/manage' : '/dashboard/products/order-history',
    key: eventKey ? `product-escrow-released:${role}:${clean(eventKey, 100)}` : undefined,
    priority: 'medium',
  }, deps);
};

/** Product order was refunded while supplier escrow was still held. */
export const notifyProductRefundDuringHold = ({
  supplierId, orderId, orderNumber, amount, eventKey = '',
}, deps = {}) => {
  const reference = clean(orderNumber, 80) || 'the order';
  return notify({
    recipientId: supplierId,
    title: `Supplier escrow cancelled: ${reference}`,
    body: `Order ${reference} was refunded during the buyer-protection hold. The supplier payout of ${naira(amount)} was cancelled.`,
    icon: 'undo',
    link: '/dashboard/products/manage',
    key: eventKey ? `product-refund-hold:${clean(eventKey, 100)}` : undefined,
    priority: 'high',
  }, deps);
};

export { notify as notifyCommerce };
