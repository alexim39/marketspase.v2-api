import express from 'express';
import { z } from 'zod';
import { validate } from '../../../shared/http/validate.js';
import { requireAuth } from '../../../shared/http/requireAuth.js';
import { rateLimit, userKey } from '../../../shared/http/rateLimit.js';
import { mongoRateLimit } from '../../../shared/http/mongoRateLimit.js';
import { idempotency } from '../../../shared/http/idempotency.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { sendSuccess } from '../../../shared/http/sendSuccess.js';
import { ConflictException, ValidationException } from '../../../shared/domain/AppError.js';
import { env } from '../../../shared/config/env.js';
import { recordAudit } from '../../audit/index.js';
import { buildImageStore, publicIdFromUrl } from '../../settings/infrastructure/CloudinaryClient.js';
import { logger } from '../../../shared/observability/logger.js';
import { StoreRepository } from '../infrastructure/Store.mongo.repository.js';
import { StoreOrderRepository } from '../infrastructure/StoreOrder.mongo.repository.js';
import { StoreCustomerLeadRepository } from '../infrastructure/StoreCustomerLead.mongo.repository.js';
import { StoreAnalyticsRepository } from '../infrastructure/StoreAnalytics.mongo.repository.js';
import { StoreReviewRepository } from '../infrastructure/StoreReview.mongo.repository.js';
import { StoreQuestionRepository } from '../infrastructure/StoreQuestion.mongo.repository.js';
import { buildProductSharePayload } from '../domain/StoreShare.js';
import {
  createCustomerAccessToken,
  customerOrdersUrl,
  normaliseCustomerEmail,
  verifyCustomerAccessToken,
} from '../domain/StoreCustomerAccess.js';
import { sendEmail } from '../../../services/emailService.js';
import { storeImageUpload } from './StoreImage.upload.js';
import { storeMediaUpload } from './StoreMedia.upload.js';
import { storeCsvUpload } from './StoreCsv.upload.js';
import {
  StoreListQuerySchema,
  StoreOrderCreateSchema,
  StoreOrderListQuerySchema,
  StoreOrderParamsSchema,
  StoreOrderReferenceSchema,
  StoreOrderUpdateSchema,
  StoreCustomerLeadQuerySchema,
  StoreCustomerLeadParamsSchema,
  StoreCustomerLeadUpdateSchema,
  StoreCustomerLeadOutreachSchema,
  StoreCustomerLeadCommunicationSchema,
  StoreQuestionCreateSchema,
  StoreQuestionParamsSchema,
  StoreQuestionQuerySchema,
  StoreQuestionUpdateSchema,
  StoreProductSearchQuerySchema,
  StoreAnalyticsEventSchema,
  StoreReviewCreateSchema,
  StoreReviewParamsSchema,
  StoreReviewReplySchema,
  StoreStatementQuerySchema,
  StoreProductParamsSchema,
  StoreProductUpdateSchema,
  StorePartnerListingSchema,
  StorePublicProductParamsSchema,
  StoreReturnCreateSchema,
  StoreReturnListQuerySchema,
  StoreReturnParamsSchema,
  StoreReturnUpdateSchema,
  StoreSlugParamsSchema,
  StoreUpdateSchema,
} from './Store.validator.js';

export const buildStoreRouter = (deps = {}) => {
  const repo = deps.repo ?? new StoreRepository();
  const orderRepo = deps.orderRepo ?? new StoreOrderRepository();
  const customerLeads = deps.customerLeads ?? new StoreCustomerLeadRepository();
  const analytics = deps.analytics ?? new StoreAnalyticsRepository();
  const reviews = deps.reviews ?? new StoreReviewRepository();
  const questions = deps.questions ?? new StoreQuestionRepository();
  const images = deps.images ?? buildImageStore({
    ...(env.cloudinary ?? {}),
    folder: 'marketspase-stores',
    label: 'Store image',
  });
  const auth = deps.auth ?? requireAuth;
  const audit = deps.audit ?? recordAudit;
  const orderIdempotency = deps.idempotency ?? idempotency({ required: true });
  const router = express.Router();
  const listingLimit = rateLimit({
    name: 'store-listing',
    windowMs: 3600000,
    max: 10,
    key: userKey,
  });
  const listingHourLimit = mongoRateLimit({
    name: 'store-listing',
    windowMs: 3600000,
    max: 10,
    key: userKey,
  });
  /** Checkout creation is public money movement: cap it per IP. */
  const checkoutLimit = rateLimit({
    name: 'store-checkout',
    windowMs: 3600000,
    max: 20,
    key: (req) => `${req.ip}:${String(req.params?.slug ?? '')}`,
  });
  /** Order lookups are public; keep enumeration attempts cheap. */
  const orderLookupLimit = rateLimit({
    name: 'store-order-lookup',
    windowMs: 600000,
    max: 60,
  });
  const customerAccessLimit = rateLimit({
    name: 'store-customer-access',
    windowMs: 3600000,
    max: 5,
    key: (req) => String(req.ip ?? 'unknown'),
  });
  const questionLimit = rateLimit({
    name: 'store-question',
    windowMs: 3600000,
    max: 5,
    key: (req) => `${req.ip}:${String(req.params?.slug ?? '')}`,
  });
  const shareBaseUrl = (req) => (
    String(process.env.SHARE_PUBLIC_BASE_URL ?? '').trim()
    || `${req.protocol}://${req.get('host')}`
  );

  // ── Partner-owned store management (must precede /:slug) ──────────────
  router.get('/me', auth, asyncHandler(async (req, res) => {
    const data = await repo.getMyStore(req.auth.partnerId);
    return sendSuccess(res, { data });
  }));

  router.patch(
    '/me',
    auth,
    validate({ body: StoreUpdateSchema }),
    asyncHandler(async (req, res) => {
      const previous = await repo.getMyStore(req.auth.partnerId);
      const data = await repo.updateMyStore(req.auth.partnerId, req.validated.body);
      for (const kind of ['logo', 'banner']) {
        if (req.validated.body[kind] === undefined) continue;
        const oldUrl = previous.store?.[kind];
        const newUrl = data?.[kind];
        if (!oldUrl || oldUrl === newUrl) continue;
        const publicId = publicIdFromUrl(oldUrl);
        if (publicId) await images.destroy(publicId).catch(() => null);
      }
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.update',
        targetType: 'store',
        targetId: data.id,
        detail: { status: data.status, autoPublish: data.autoPublish },
      });
      return sendSuccess(res, { message: 'Store updated', data });
    }),
  );

  router.post(
    '/me/images',
    auth,
    storeImageUpload.single('image'),
    asyncHandler(async (req, res) => {
      const kind = String(req.body?.kind ?? '').trim().toLowerCase();
      if (!['logo', 'banner'].includes(kind)) {
        throw new ValidationException('Choose logo or banner for this image');
      }
      if (!req.file?.buffer) throw new ValidationException('Choose an image to upload');
      const stored = await images.upload(req.file.buffer, {
        publicId: `store-${req.auth.partnerId}-${kind}-${Date.now()}`,
      });
      return sendSuccess(res, {
        message: `${kind === 'logo' ? 'Logo' : 'Banner'} uploaded`,
        data: { url: stored.url, kind },
      });
    }),
  );

  router.post(
    '/me/media',
    auth,
    storeMediaUpload.single('file'),
    asyncHandler(async (req, res) => {
      if (!req.file?.buffer) throw new ValidationException('Choose an image or video to upload');
      const type = String(req.file.mimetype ?? '').startsWith('video/') ? 'video' : 'image';
      if (type === 'image' && req.file.size > 8 * 1024 * 1024) {
        throw new ValidationException('Images must be 8 MB or smaller');
      }
      const stored = await images.upload(req.file.buffer, {
        resourceType: type,
        publicId: `store-${req.auth.partnerId}-media-${Date.now()}`,
      });
      return sendSuccess(res, {
        message: `${type === 'video' ? 'Video' : 'Image'} uploaded`,
        data: {
          type,
          url: stored.url,
          thumbnailUrl: stored.thumbnailUrl || (type === 'image' ? stored.url : ''),
          width: stored.width ?? null,
          height: stored.height ?? null,
          duration: stored.duration ?? null,
        },
      });
    }),
  );

  router.get(
    '/me/orders',
    auth,
    validate({ query: StoreOrderListQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.listPartnerOrders(req.auth.partnerId, req.validated.query);
      return sendSuccess(res, { data });
    }),
  );

  router.get('/me/earnings', auth, asyncHandler(async (req, res) => {
    const data = await orderRepo.getPartnerEarnings(req.auth.partnerId);
    return sendSuccess(res, { data });
  }));

  router.get(
    '/me/statement',
    auth,
    validate({ query: StoreStatementQuerySchema }),
    asyncHandler(async (req, res) => {
      const statement = await orderRepo.getPartnerStatement(
        req.auth.partnerId,
        req.validated.query,
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${statement.filename}"`,
      );
      return res.send(statement.csv);
    }),
  );

  router.get(
    '/me/analytics',
    auth,
    validate({ query: z.object({ days: z.coerce.number().int().min(7).max(180).optional().default(30) }) }),
    asyncHandler(async (req, res) => {
      const data = await analytics.getPartnerAnalytics(req.auth.partnerId, req.validated.query);
      return sendSuccess(res, { data });
    }),
  );

  router.get(
    '/me/reviews',
    auth,
    validate({ query: z.object({ limit: z.coerce.number().int().min(1).max(100).optional().default(50) }) }),
    asyncHandler(async (req, res) => {
      const data = await reviews.listForPartner(req.auth.partnerId, req.validated.query);
      return sendSuccess(res, { data });
    }),
  );

  router.patch(
    '/me/reviews/:reviewId/reply',
    auth,
    validate({ params: StoreReviewParamsSchema, body: StoreReviewReplySchema }),
    asyncHandler(async (req, res) => {
      const data = await reviews.replyForPartner(
        req.auth.partnerId,
        req.validated.params.reviewId,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.review.reply',
        targetType: 'store-review',
        targetId: req.validated.params.reviewId,
        detail: { replied: Boolean(req.validated.body.body) },
      });
      return sendSuccess(res, {
        message: req.validated.body.body ? 'Reply published' : 'Reply removed',
        data,
      });
    }),
  );

  router.get(
    '/me/questions',
    auth,
    validate({ query: StoreQuestionQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await questions.listForPartner(req.auth.partnerId, req.validated.query);
      return sendSuccess(res, { data });
    }),
  );

  router.patch(
    '/me/questions/:questionId',
    auth,
    validate({ params: StoreQuestionParamsSchema, body: StoreQuestionUpdateSchema }),
    asyncHandler(async (req, res) => {
      const data = await questions.updateForPartner(
        req.auth.partnerId,
        req.validated.params.questionId,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.question.update',
        targetType: 'store-question',
        targetId: req.validated.params.questionId,
        detail: { status: data.status },
      });
      return sendSuccess(res, { message: 'Question updated', data });
    }),
  );

  router.get(
    '/me/returns',
    auth,
    validate({ query: StoreReturnListQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.listPartnerReturns(req.auth.partnerId, req.validated.query);
      return sendSuccess(res, { data });
    }),
  );

  router.patch(
    '/me/returns/:returnId',
    auth,
    validate({ params: StoreReturnParamsSchema, body: StoreReturnUpdateSchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.updatePartnerReturn(
        req.auth.partnerId,
        req.validated.params.returnId,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.return.update',
        targetType: 'store-return',
        targetId: req.validated.params.returnId,
        detail: { status: data.status },
      });
      return sendSuccess(res, { message: `Return ${data.status}`, data });
    }),
  );

  router.get(
    '/me/customer-leads',
    auth,
    validate({ query: StoreCustomerLeadQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await customerLeads.list(req.auth.partnerId, req.validated.query);
      return sendSuccess(res, {
        message: 'Customer leads retrieved',
        data: data.items,
        meta: {
          total: data.total,
          limit: req.validated.query.limit,
          skip: req.validated.query.skip,
          summary: data.summary,
          statusCounts: data.statusCounts,
        },
      });
    }),
  );

  router.patch(
    '/me/customer-leads/:leadId',
    auth,
    validate({ params: StoreCustomerLeadParamsSchema, body: StoreCustomerLeadUpdateSchema }),
    asyncHandler(async (req, res) => {
      const data = await customerLeads.update(
        req.auth.partnerId,
        req.validated.params.leadId,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.customer-lead.update',
        targetType: 'store-customer-lead',
        targetId: req.validated.params.leadId,
        detail: { status: data.status },
      });
      return sendSuccess(res, { message: 'Customer updated', data });
    }),
  );

  router.post(
    '/me/customer-leads/:leadId/outreach',
    auth,
    validate({ params: StoreCustomerLeadParamsSchema, body: StoreCustomerLeadOutreachSchema }),
    asyncHandler(async (req, res) => {
      const data = await customerLeads.recordOutreach(
        req.auth.partnerId,
        req.validated.params.leadId,
        req.validated.body.channel,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.customer-lead.outreach',
        targetType: 'store-customer-lead',
        targetId: req.validated.params.leadId,
        detail: { channel: req.validated.body.channel },
      });
      return sendSuccess(res, { message: 'Outreach recorded', data });
    }),
  );

  router.post(
    '/me/customer-leads/:leadId/communications',
    auth,
    validate({ params: StoreCustomerLeadParamsSchema, body: StoreCustomerLeadCommunicationSchema }),
    asyncHandler(async (req, res) => {
      const data = await customerLeads.recordCommunication(
        req.auth.partnerId,
        req.validated.params.leadId,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.customer-lead.communication',
        targetType: 'store-customer-lead',
        targetId: req.validated.params.leadId,
        detail: {
          channel: req.validated.body.channel,
          outcome: req.validated.body.outcome,
        },
      });
      return sendSuccess(res, { message: 'Conversation logged', data });
    }),
  );

  router.patch(
    '/me/orders/:orderId',
    auth,
    validate({ params: StoreOrderParamsSchema, body: StoreOrderUpdateSchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.updatePartnerOrder(
        req.auth.partnerId,
        req.validated.params.orderId,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.order.update',
        targetType: 'store-order',
        targetId: req.validated.params.orderId,
        detail: { status: data.status },
      });
      return sendSuccess(res, { message: `Order marked ${data.status}`, data });
    }),
  );

  router.get('/me/products', auth, asyncHandler(async (req, res) => {
    const data = await repo.listMyProducts(req.auth.partnerId);
    return sendSuccess(res, { data });
  }));

  router.get('/me/products/export', auth, asyncHandler(async (req, res) => {
    const csv = await repo.exportProductsCsv(req.auth.partnerId);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="marketspase-products-${new Date().toISOString().slice(0, 10)}.csv"`,
    );
    return res.send(csv);
  }));

  router.post(
    '/me/products/import',
    auth,
    listingLimit,
    storeCsvUpload.single('file'),
    asyncHandler(async (req, res) => {
      if (!req.file?.buffer) throw new ValidationException('Choose a CSV file to import');
      const data = await repo.importProductsCsv(
        req.auth.partnerId,
        req.file.buffer.toString('utf8'),
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.products.import',
        targetType: 'store-product',
        targetId: req.auth.partnerId,
        detail: { updated: data.updated, errors: data.errors.length },
      });
      return sendSuccess(res, {
        message: `${data.updated} listing${data.updated === 1 ? '' : 's'} updated`,
        data,
      });
    }),
  );

  router.patch(
    '/me/products/:id',
    auth,
    listingLimit,
    listingHourLimit,
    validate({ params: StoreProductParamsSchema, body: StoreProductUpdateSchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.updateProduct(
        req.auth.partnerId,
        req.validated.params.id,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.product.update',
        targetType: 'store-product',
        targetId: data.id,
        detail: { status: data.status, retailPrice: data.retailPrice },
      });
      return sendSuccess(res, { message: 'Listing updated', data });
    }),
  );

  router.delete(
    '/me/products/:id',
    auth,
    listingLimit,
    listingHourLimit,
    validate({ params: StoreProductParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.deleteProduct(req.auth.partnerId, req.validated.params.id);
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.product.delete',
        targetType: 'store-product',
        targetId: data.id,
      });
      return sendSuccess(res, { message: 'Listing removed', data });
    }),
  );

  router.post(
    '/me/listings',
    auth,
    listingLimit,
    listingHourLimit,
    validate({ body: StorePartnerListingSchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.createPartnerListing(req.auth.partnerId, req.validated.body);
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.partner-listing.create',
        targetType: 'store-product',
        targetId: data.id,
        detail: { productId: data.productId, retailPrice: data.retailPrice },
      });
      return sendSuccess(res, { message: 'Product added to your store', data });
    }),
  );

  router.get('/supplier/orders', auth, asyncHandler(async (req, res) => {
    const data = await orderRepo.listSupplierOrders(req.auth.partnerId, {
      status: req.query.status,
      limit: Math.min(Math.max(Number(req.query.limit) || 100, 1), 200),
    });
    return sendSuccess(res, { data });
  }));

  router.patch(
    '/supplier/orders/:orderId',
    auth,
    validate({ params: StoreOrderParamsSchema, body: StoreOrderUpdateSchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.updateSupplierOrder(
        req.auth.partnerId,
        req.validated.params.orderId,
        req.validated.body,
      );
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.supplier-order.update',
        targetType: 'store-order',
        targetId: req.validated.params.orderId,
        detail: { status: data.status },
      });
      return sendSuccess(res, { message: `Order marked ${data.status}`, data });
    }),
  );

  router.get('/me/receipts', auth, asyncHandler(async (req, res) => {
    const data = await repo.listReceipts(req.auth.partnerId);
    return sendSuccess(res, { data });
  }));

  router.post(
    '/me/receipts/:orderId/confirm',
    auth,
    validate({ params: StoreOrderParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.confirmReceipt(req.auth.partnerId, req.validated.params.orderId);
      void audit({
        actorId: req.auth.partnerId,
        action: 'store.receipt.confirm',
        targetType: 'order',
        targetId: req.validated.params.orderId,
        detail: { credited: data.credited, listings: data.listings.length },
      });
      return sendSuccess(res, {
        message: `${data.credited} unit${data.credited === 1 ? '' : 's'} added to your store`,
        data,
      });
    }),
  );

  // ── Public storefront ─────────────────────────────────────────────────
  router.get(
    '/',
    validate({ query: StoreListQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.listPublicStores(req.validated.query);
      res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      return sendSuccess(res, { data: data.data, meta: data.meta });
    }),
  );

  router.post(
    '/payments/webhook',
    asyncHandler(async (req, res) => {
      try {
        const data = await orderRepo.handleWebhook({
          payload: req.body ?? {},
          rawBody: req.rawBody,
          signature: req.get('x-paystack-signature'),
        });
        return sendSuccess(res, { message: 'Webhook handled', data });
      } catch (error) {
        if (error?.code === 'BAD_SIGNATURE' || error?.code === 'AMOUNT_MISMATCH') {
          return res.status(400).json({ message: error.message, success: false, code: error.code });
        }
        throw error;
      }
    }),
  );

  router.post(
    '/customer/access',
    customerAccessLimit,
    validate({ body: z.object({ email: z.string().trim().email().max(254) }) }),
    asyncHandler(async (req, res) => {
      const email = normaliseCustomerEmail(req.validated.body.email);
      const orders = await orderRepo.listCustomerOrders(email);
      if (orders.length > 0) {
        const token = createCustomerAccessToken(email);
        const url = customerOrdersUrl(token);
        const escape = (value) => String(value ?? '')
          .replaceAll('&', '&amp;')
          .replaceAll('<', '&lt;')
          .replaceAll('>', '&gt;')
          .replaceAll('"', '&quot;');
        await sendEmail(
          email,
          'Your MarketSpase Store orders',
          `<p>Use the secure link below to see your recent MarketSpase Store orders and track delivery.</p>
           <p><a href="${escape(url)}">View my orders</a></p>
           <p style="color:#667085;font-size:12px">This link expires in 30 minutes. If you did not request it, you can ignore this email.</p>`,
          { title: 'Your orders', actionUrl: url, actionLabel: 'View my orders' },
        ).catch(() => null);
      }
      return sendSuccess(res, {
        message: 'If that email has orders, a secure link is on its way.',
        data: { requested: true },
      });
    }),
  );

  router.get(
    '/customer/orders',
    validate({ query: z.object({ token: z.string().trim().min(10).max(500) }) }),
    asyncHandler(async (req, res) => {
      const payload = verifyCustomerAccessToken(req.validated.query.token);
      if (!payload) {
        throw new ValidationException('This order link is invalid or has expired');
      }
      const data = await orderRepo.listCustomerOrders(payload.email);
      return sendSuccess(res, { data });
    }),
  );

  router.post(
    '/:slug/orders',
    checkoutLimit,
    validate({ params: StoreSlugParamsSchema, body: StoreOrderCreateSchema }),
    orderIdempotency,
    asyncHandler(async (req, res) => {
      const data = await orderRepo.createOrder(req.validated.params.slug, req.validated.body);
      return sendSuccess(res, {
        message: 'Checkout opened — complete payment with Paystack',
        data,
        meta: {
          next_steps: {
            order_id: data.order?.id ?? null,
            order_number: data.order?.orderNumber ?? null,
            reference: data.order?.reference ?? null,
            action: 'complete_payment',
            checkout_url: data.checkoutUrl,
            escrow_status: 'not_funded',
          },
        },
      });
    }),
  );

  const orderToken = (req) => (
    String(req.query?.token ?? req.get('x-order-token') ?? '').trim()
  );

  router.get(
    '/orders/:reference',
    orderLookupLimit,
    validate({ params: StoreOrderReferenceSchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.getOrder(req.validated.params.reference, {
        token: orderToken(req),
      });
      logger.info('store_order_tracking_accessed', {
        reference: req.validated.params.reference,
        ip: req.ip ?? null,
      });
      return sendSuccess(res, { data });
    }),
  );

  router.post(
    '/orders/:reference/verify',
    orderLookupLimit,
    validate({ params: StoreOrderReferenceSchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.verifyOrder(req.validated.params.reference, {
        token: orderToken(req),
      });
      return sendSuccess(res, { message: 'Payment status checked', data });
    }),
  );

  router.get(
    '/products/categories',
    asyncHandler(async (_req, res) => {
      const data = await analytics.productCategories();
      res.set('Cache-Control', 'public, max-age=120, stale-while-revalidate=300');
      return sendSuccess(res, { data });
    }),
  );

  router.get(
    '/products/search',
    validate({ query: StoreProductSearchQuerySchema }),
    asyncHandler(async (req, res) => {
      const data = await analytics.searchProducts(req.validated.query);
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return sendSuccess(res, { data: data.data, meta: data.meta });
    }),
  );

  router.post(
    '/analytics/events',
    rateLimit({
      name: 'store-analytics',
      windowMs: 60000,
      max: 120,
      key: (req) => `${req.ip}:${String(req.body?.slug ?? '')}`,
    }),
    validate({ body: StoreAnalyticsEventSchema }),
    asyncHandler(async (req, res) => {
      const data = await analytics.recordEvent(req.validated.body);
      return sendSuccess(res, { data });
    }),
  );

  router.post(
    '/orders/:reference/reviews',
    orderLookupLimit,
    validate({ params: StoreOrderReferenceSchema, body: StoreReviewCreateSchema }),
    asyncHandler(async (req, res) => {
      const data = await reviews.createForOrder(
        req.validated.params.reference,
        orderToken(req),
        req.validated.body,
      );
      return sendSuccess(res, { message: 'Review published — thank you', data });
    }),
  );

  router.post(
    '/orders/:reference/review-media',
    orderLookupLimit,
    storeMediaUpload.single('file'),
    validate({ params: StoreOrderReferenceSchema }),
    asyncHandler(async (req, res) => {
      const order = await orderRepo.getOrder(req.validated.params.reference, {
        token: orderToken(req),
      });
      if (order.status !== 'delivered') {
        throw new ConflictException('Review media opens after the order is delivered');
      }
      if (!req.file?.buffer) throw new ValidationException('Choose an image or video to upload');
      const type = String(req.file.mimetype ?? '').startsWith('video/') ? 'video' : 'image';
      if (type === 'image' && req.file.size > 8 * 1024 * 1024) {
        throw new ValidationException('Images must be 8 MB or smaller');
      }
      const stored = await images.upload(req.file.buffer, {
        resourceType: type,
        publicId: `store-review-${req.validated.params.reference}-${Date.now()}`,
      });
      return sendSuccess(res, {
        message: `${type === 'video' ? 'Video' : 'Image'} uploaded`,
        data: {
          type,
          url: stored.url,
          thumbnailUrl: stored.thumbnailUrl || (type === 'image' ? stored.url : ''),
          width: stored.width ?? null,
          height: stored.height ?? null,
          duration: stored.duration ?? null,
        },
      });
    }),
  );

  router.post(
    '/orders/:reference/received',
    orderLookupLimit,
    validate({ params: StoreOrderReferenceSchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.markCustomerReceived(
        req.validated.params.reference,
        orderToken(req),
      );
      return sendSuccess(res, { message: 'Delivery confirmed — thank you', data });
    }),
  );

  router.get(
    '/orders/:reference/return',
    orderLookupLimit,
    validate({ params: StoreOrderReferenceSchema }),
    asyncHandler(async (req, res) => {
      const order = await orderRepo.getOrder(req.validated.params.reference, {
        token: orderToken(req),
      });
      return sendSuccess(res, { data: order.returnRequest ?? null });
    }),
  );

  router.post(
    '/orders/:reference/returns',
    orderLookupLimit,
    validate({ params: StoreOrderReferenceSchema, body: StoreReturnCreateSchema }),
    asyncHandler(async (req, res) => {
      const data = await orderRepo.requestReturn(
        req.validated.params.reference,
        orderToken(req),
        req.validated.body,
      );
      return sendSuccess(res, { message: 'Return requested', data });
    }),
  );

  router.get(
    '/resolve/:handle',
    validate({ params: z.object({ handle: z.string().trim().min(1).max(80) }) }),
    asyncHandler(async (req, res) => {
      const data = await repo.resolvePublicSlug(req.validated.params.handle);
      res.set('Cache-Control', 'public, max-age=60');
      return sendSuccess(res, { data });
    }),
  );

  router.get(
    '/:slug/products/:productId/reviews',
    validate({ params: StorePublicProductParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await reviews.listForProduct(
        req.validated.params.slug,
        req.validated.params.productId,
      );
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return sendSuccess(res, { data });
    }),
  );

  router.get(
    '/:slug/products/:productId/questions',
    validate({ params: StorePublicProductParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await questions.listForProduct(
        req.validated.params.slug,
        req.validated.params.productId,
      );
      res.set('Cache-Control', 'public, max-age=30, stale-while-revalidate=120');
      return sendSuccess(res, { data });
    }),
  );

  router.post(
    '/:slug/products/:productId/questions',
    questionLimit,
    validate({ params: StorePublicProductParamsSchema, body: StoreQuestionCreateSchema }),
    asyncHandler(async (req, res) => {
      const data = await questions.ask(
        req.validated.params.slug,
        req.validated.params.productId,
        req.validated.body,
      );
      return sendSuccess(res, { message: 'Question sent to the store', data });
    }),
  );

  router.get(
    '/:slug/products/:productId',
    validate({ params: StorePublicProductParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.getPublicProduct(
        req.validated.params.slug,
        req.validated.params.productId,
      );
      res.set('Cache-Control', 'no-cache');
      return sendSuccess(res, { data });
    }),
  );

  router.get(
    '/:slug/products/:productId/share',
    validate({ params: StorePublicProductParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.getPublicProduct(
        req.validated.params.slug,
        req.validated.params.productId,
      );
      const share = buildProductSharePayload({
        store: data.store,
        product: data.product,
        shareBaseUrl: shareBaseUrl(req),
      });
      res.set('Cache-Control', 'public, max-age=60');
      return sendSuccess(res, { data: share });
    }),
  );

  router.get(
    '/:slug',
    validate({ params: StoreSlugParamsSchema }),
    asyncHandler(async (req, res) => {
      const data = await repo.getPublicStore(req.validated.params.slug);
      res.set('Cache-Control', 'no-cache');
      return sendSuccess(res, { data });
    }),
  );

  return router;
};

export default buildStoreRouter();
