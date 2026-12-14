import mongoose from 'mongoose';
import {
  ConflictException,
  NotFoundException,
  ValidationException,
} from '../../../shared/domain/AppError.js';
import {
  StoreModel,
  StoreOrderModel,
  StoreProductModel,
  StoreReviewModel,
} from './Store.models.js';
import { verifyStoreOrderAccessToken } from '../domain/StoreOrderAccess.js';

const hasId = (value) => /^[a-fA-F0-9]{24}$/.test(String(value ?? ''));
const text = (value, max) => String(value ?? '').trim().slice(0, max);
const round = (value) => Math.round((Number(value) || 0) * 100) / 100;

const publicReview = (row) => ({
  id: String(row._id),
  productId: String(row.storeProductId),
  productName: row.productName ?? '',
  productImage: row.productImage ?? '',
  customerName: row.customerName || 'Verified buyer',
  rating: Number(row.rating) || 0,
  title: row.title ?? '',
  body: row.body ?? '',
  media: (row.media ?? []).map((item) => ({
    type: item.type === 'video' ? 'video' : 'image',
    url: item.url ?? '',
    thumbnailUrl: item.thumbnailUrl ?? '',
    width: item.width ?? null,
    height: item.height ?? null,
    duration: item.duration ?? null,
  })),
  partnerReply: row.partnerReply?.body
    ? { body: row.partnerReply.body, repliedAt: row.partnerReply.repliedAt ?? null }
    : null,
  status: row.status ?? 'approved',
  createdAt: row.createdAt ?? null,
});

const customerLabel = (name) => {
  const parts = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'Verified buyer';
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].slice(0, 1).toUpperCase()}.`;
};

const refreshProductRating = async (storeProductId) => {
  const rows = await StoreReviewModel.aggregate([
    { $match: { storeProductId: new mongoose.Types.ObjectId(storeProductId), status: 'approved' } },
    {
      $group: {
        _id: null,
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);
  const average = round(rows[0]?.average);
  const count = Number(rows[0]?.count) || 0;
  await StoreProductModel.updateOne(
    { _id: storeProductId },
    { $set: { ratingAvg: average, ratingCount: count } },
  ).catch(() => null);
};

export class StoreReviewRepository {
  async listForProduct(slug, productId, { limit = 20 } = {}) {
    if (!hasId(productId)) throw new NotFoundException('Product not found');
    const store = await StoreModel.findOne({ slug: text(slug, 80).toLowerCase(), status: 'published' })
      .select('_id')
      .lean();
    if (!store) throw new NotFoundException('Store not found');
    const product = await StoreProductModel.findOne({
      _id: productId,
      storeId: store._id,
      status: 'published',
    }).select('_id ratingAvg ratingCount').lean();
    if (!product) throw new NotFoundException('Product not found');
    const rows = await StoreReviewModel.find({
      storeProductId: product._id,
      status: 'approved',
    })
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(Number(limit) || 20, 1), 50))
      .lean();
    return {
      ratingAvg: round(product.ratingAvg),
      ratingCount: Number(product.ratingCount) || 0,
      reviews: rows.map(publicReview),
    };
  }

  async createForOrder(reference, token, { storeProductId, rating, title = '', body = '', media = [] } = {}) {
    if (!hasId(storeProductId)) throw new ValidationException('Choose a product to review');
    const order = await StoreOrderModel.findOne({ reference: text(reference, 80) }).lean();
    if (!order || !verifyStoreOrderAccessToken(order, token)) {
      throw new NotFoundException('Order not found');
    }
    if (order.status !== 'delivered') {
      throw new ConflictException('Reviews open after the order is delivered');
    }
    const item = (order.items ?? []).find((row) => String(row.storeProductId) === String(storeProductId));
    if (!item) throw new ValidationException('This product is not in the order');
    const numericRating = Math.min(Math.max(Math.floor(Number(rating) || 0), 1), 5);
    try {
      const review = await StoreReviewModel.create({
        storeId: order.storeId,
        partnerId: order.partnerId,
        storeProductId: item.storeProductId,
        orderId: order._id,
        customerName: customerLabel(order.customer?.name),
        productName: item.name,
        productImage: item.image,
        rating: numericRating,
        title: text(title, 120),
        body: text(body, 1000),
        media: (Array.isArray(media) ? media : []).slice(0, 3).map((item, index) => ({
          type: item?.type === 'video' ? 'video' : 'image',
          url: text(item?.url, 1000),
          thumbnailUrl: text(item?.thumbnailUrl, 1000),
          width: item?.width ?? null,
          height: item?.height ?? null,
          duration: item?.duration ?? null,
          order: index,
        })).filter((item) => item.url),
        status: 'approved',
      });
      await refreshProductRating(item.storeProductId);
      return publicReview(review.toObject());
    } catch (error) {
      if (error?.code === 11000) {
        throw new ConflictException('You already reviewed this product for this order');
      }
      throw error;
    }
  }

  async replyForPartner(partnerId, reviewId, { body = '' } = {}) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    if (!hasId(reviewId)) throw new ValidationException('Invalid review');
    const clean = text(body, 800);
    const review = await StoreReviewModel.findOneAndUpdate(
      { _id: reviewId, partnerId },
      {
        $set: {
          'partnerReply.body': clean,
          'partnerReply.repliedAt': clean ? new Date() : null,
        },
      },
      { new: true },
    ).lean();
    if (!review) throw new NotFoundException('Review not found');
    return publicReview(review);
  }

  async listForPartner(partnerId, { limit = 50 } = {}) {
    if (!hasId(partnerId)) throw new ValidationException('Invalid partner');
    const rows = await StoreReviewModel.find({ partnerId, status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(Number(limit) || 50, 1), 100))
      .lean();
    return rows.map(publicReview);
  }

  async listForAdmin({ status = null, limit = 100 } = {}) {    const filter = status ? { status } : {};
    const rows = await StoreReviewModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(Math.min(Math.max(Number(limit) || 100, 1), 200))
      .lean();
    return rows.map((row) => ({
      ...publicReview(row),
      storeId: String(row.storeId),
      partnerId: String(row.partnerId),
      orderId: String(row.orderId),
      hiddenReason: row.hiddenReason ?? '',
      moderatedAt: row.moderatedAt ?? null,
    }));
  }

  async moderate(reviewId, { status, reason = '' } = {}, adminId = null) {
    if (!hasId(reviewId)) throw new ValidationException('Invalid review');
    if (!['approved', 'hidden'].includes(status)) throw new ValidationException('Invalid review status');
    const review = await StoreReviewModel.findByIdAndUpdate(
      reviewId,
      {
        $set: {
          status,
          hiddenReason: status === 'hidden' ? text(reason, 300) : '',
          moderatedAt: new Date(),
          moderatedBy: adminId && hasId(adminId) ? adminId : null,
        },
      },
      { new: true },
    ).lean();
    if (!review) throw new NotFoundException('Review not found');
    await refreshProductRating(review.storeProductId);
    return publicReview(review);
  }
}
