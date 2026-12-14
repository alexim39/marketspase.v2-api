import { z } from 'zod';

const text = (max) => z.string().trim().max(max).optional();

const storeMediaItemSchema = z.object({
  type: z.enum(['image', 'video']).optional().default('image'),
  url: z.string().trim().min(1).max(1000),
  thumbnailUrl: z.string().trim().max(1000).optional().default(''),
  width: z.coerce.number().min(0).optional().nullable(),
  height: z.coerce.number().min(0).optional().nullable(),
  duration: z.coerce.number().min(0).optional().nullable(),
  order: z.coerce.number().int().min(0).optional().default(0),
});

export const StoreListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  state: z.string().trim().max(120).optional(),
  city: z.string().trim().max(120).optional(),
  limit: z.coerce.number().int().min(1).max(50).optional().default(30),
  cursor: z.string().trim().max(500).optional(),
});

export const StoreProductSearchQuerySchema = z.object({
  q: z.string().trim().max(120).optional().default(''),
  category: z.string().trim().max(80).optional().default(''),
  state: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().max(120).optional().default(''),
  minPrice: z.coerce.number().min(0).max(100000000).optional(),
  maxPrice: z.coerce.number().min(0).max(100000000).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sort: z.enum(['relevance', 'newest', 'price_asc', 'price_desc', 'rating']).optional().default('relevance'),
  limit: z.coerce.number().int().min(1).max(48).optional().default(24),
  cursor: z.string().trim().max(500).optional(),
});

export const StoreAnalyticsEventSchema = z.object({
  type: z.enum([
    'store_view', 'product_view', 'add_to_cart', 'checkout_started', 'share_click', 'whatsapp_click',
  ]),
  slug: z.string().trim().min(1).max(80),
  productId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product').optional().nullable(),
  sessionKey: z.string().trim().min(8).max(80),
  channel: z.string().trim().max(40).optional().default(''),
  referrer: z.string().trim().max(500).optional().default(''),
  path: z.string().trim().max(300).optional().default(''),
});

export const StoreReviewCreateSchema = z.object({
  storeProductId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product'),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().max(120).optional().default(''),
  body: z.string().trim().max(1000).optional().default(''),
  media: z.array(storeMediaItemSchema).max(3).optional().default([]),
});

export const StoreReviewModerateSchema = z.object({
  status: z.enum(['approved', 'hidden']),
  reason: z.string().trim().max(300).optional().default(''),
});

export const StoreReviewReplySchema = z.object({
  body: z.string().trim().max(800).optional().default(''),
});

export const StoreReviewParamsSchema = z.object({
  reviewId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid review'),
});

export const StoreQuestionCreateSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  customerEmail: z.union([z.literal(''), z.string().trim().email().max(254)]).optional().default(''),
  question: z.string().trim().min(5).max(500),
});

export const StoreQuestionUpdateSchema = z.object({
  answer: z.string().trim().max(1000).optional(),
  status: z.enum(['pending', 'answered', 'hidden']).optional(),
}).refine((value) => value.answer !== undefined || value.status !== undefined, {
  message: 'Nothing to update',
});

export const StoreQuestionParamsSchema = z.object({
  questionId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid question'),
});

export const StoreQuestionQuerySchema = z.object({
  status: z.enum(['pending', 'answered', 'hidden']).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional().default(100),
});

export const StoreStatementQuerySchema = z.object({
  from: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
  to: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD').optional(),
});

export const StorePartnerListingSchema = z.object({
  productId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product'),
  retailPrice: z.coerce.number().min(0.01).max(100000000),
  stock: z.coerce.number().int().min(0).max(1000000).optional(),
});

export const StoreUpdateSchema = z.object({
  name: text(120),
  tagline: text(180),
  bio: text(4000),
  logo: text(500),
  banner: text(500),
  whatsapp: text(40),
  phone: text(40),
  instagram: text(500),
  tiktok: text(500),
  facebook: text(500),
  x: text(500),
  youtube: text(500),
  deliveryNote: text(2000),
  deliveryFee: z.coerce.number().min(0).max(1000000).optional(),
  freeDeliveryThreshold: z.coerce.number().min(0).max(100000000).optional(),
  pickupEnabled: z.boolean().optional(),
  pickupAddress: text(500),
  deliveryEstimate: text(120),
  deliveryZones: z.array(z.object({
    states: z.array(z.string().trim().min(1).max(80)).min(1).max(40),
    fee: z.coerce.number().min(0).max(1000000),
  })).max(20).optional(),
  returnPolicy: text(2000),
  paused: z.boolean().optional(),
  pauseNote: text(300),
  recoveryEnabled: z.boolean().optional(),
  recoveryDelayHours: z.coerce.number().int().min(1).max(168).optional(),
  reviewRequestEnabled: z.boolean().optional(),
  reviewRequestDelayDays: z.coerce.number().int().min(1).max(30).optional(),
  lowStockAlertsEnabled: z.boolean().optional(),
  autoPublish: z.boolean().optional(),
  status: z.enum(['draft', 'published']).optional(),
});

export const StoreProductUpdateSchema = z.object({
  retailPrice: z.coerce.number().min(0.01).max(100000000).optional(),
  compareAtPrice: z.coerce.number().min(0).max(100000000).optional(),
  stock: z.coerce.number().int().min(0).max(1000000).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(1000).optional(),
  optionName: z.string().trim().max(40).optional(),
  optionName2: z.string().trim().max(40).optional(),
  variants: z.array(z.object({
    id: z.string().trim().max(80).optional(),
    value: z.string().trim().min(1).max(60),
    value2: z.string().trim().max(60).optional().default(''),
    price: z.coerce.number().min(0.01).max(100000000),
    compareAtPrice: z.coerce.number().min(0).max(100000000).optional().default(0),
    stock: z.coerce.number().int().min(0).max(1000000),
    media: z.array(storeMediaItemSchema).max(3).optional().default([]),
  })).max(50).optional(),
  status: z.enum(['draft', 'published', 'paused']).optional(),
});

const orderStatus = z.enum([
  'pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded',
]);

export const StoreOrderCreateSchema = z.object({
  items: z.array(z.object({
    storeProductId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid store product'),
    variantId: z.string().trim().max(80).optional().default(''),
    quantity: z.coerce.number().int().min(1).max(99),
  })).min(1).max(20),
  deliveryMethod: z.enum(['delivery', 'pickup']).optional().default('delivery'),
  shareChannel: z.string().trim().max(40).optional().default(''),
  customer: z.object({
    name: z.string().trim().min(2).max(120),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().min(7).max(30),
    street: z.string().trim().min(3).max(300),
    city: z.string().trim().min(2).max(120),
    state: z.string().trim().min(2).max(120),
    country: z.string().trim().max(80).optional().default('Nigeria'),
    note: z.string().trim().max(1000).optional().default(''),
    consentToContact: z.boolean().optional().default(false),
  }),
});

export const StoreOrderUpdateSchema = z.object({
  status: z.enum(['processing', 'shipped', 'delivered']),
  courier: z.string().trim().max(120).optional(),
  trackingNumber: z.string().trim().max(120).optional(),
  trackingUrl: z.string().trim().max(500).optional(),
  note: z.string().trim().max(1000).optional(),
});

export const StoreOrderListQuerySchema = z.object({
  status: orderStatus.optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(100),
});

export const StoreOrderReferenceSchema = z.object({
  reference: z.string().trim().min(8).max(80),
});

export const StoreOrderParamsSchema = z.object({
  orderId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid order'),
});

export const StoreReturnCreateSchema = z.object({
  reason: z.string().trim().min(3).max(160),
  note: z.string().trim().max(1000).optional().default(''),
});

export const StoreReturnUpdateSchema = z.object({
  action: z.enum(['approve', 'reject', 'receive']),
  note: z.string().trim().max(1000).optional().default(''),
});

export const StoreReturnParamsSchema = z.object({
  returnId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid return'),
});

export const StoreReturnListQuerySchema = z.object({
  status: z.enum(['requested', 'approved', 'rejected', 'received', 'refunded', 'cancelled']).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional().default(100),
});

export const StoreProductParamsSchema = z.object({
  id: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid store product'),
});

export const StoreSlugParamsSchema = z.object({
  slug: z.string().trim().min(1).max(80),
});

export const StorePublicProductParamsSchema = z.object({
  slug: z.string().trim().min(1).max(80),
  productId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid product'),
});

export const StoreCustomerLeadQuerySchema = z.object({
  q: z.string().trim().max(80).optional().default(''),
  status: z.enum(['New', 'Contacted', 'Qualified', 'Converted', 'Closed']).optional(),
  segment: z.enum(['all', 'new', 'repeat', 'dormant', 'loyal', 'abandoned']).optional().default('all'),
  limit: z.coerce.number().int().min(1).max(200).optional().default(50),
  skip: z.coerce.number().int().min(0).optional().default(0),
});

export const StoreCustomerLeadParamsSchema = z.object({
  leadId: z.string().trim().regex(/^[a-fA-F0-9]{24}$/, 'Invalid customer'),
});

export const StoreCustomerLeadOutreachSchema = z.object({
  channel: z.enum(['whatsapp', 'email', 'call']),
});

export const StoreCustomerLeadCommunicationSchema = z.object({
  channel: z.enum(['whatsapp', 'email', 'call', 'note']).optional().default('note'),
  outcome: z.enum([
    'connected', 'no_answer', 'interested', 'ordered', 'not_interested', 'other',
  ]).optional().default('other'),
  note: z.string().trim().max(500).optional().default(''),
});

export const StoreCustomerLeadUpdateSchema = z.object({
  status: z.enum(['New', 'Contacted', 'Qualified', 'Converted', 'Closed']).optional(),
  partnerNotes: z.string().trim().max(2000).optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).optional(),
}).refine((v) => Object.keys(v).length > 0, { message: 'Nothing to update' });
