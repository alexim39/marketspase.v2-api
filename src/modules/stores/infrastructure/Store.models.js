import mongoose from 'mongoose';

const socialSchema = {
  instagram: { type: String, default: '', trim: true },
  tiktok: { type: String, default: '', trim: true },
  facebook: { type: String, default: '', trim: true },
  x: { type: String, default: '', trim: true },
  youtube: { type: String, default: '', trim: true },
};

const storeSchema = new mongoose.Schema(
  {
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      unique: true,
      index: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    name: { type: String, default: '', trim: true },
    tagline: { type: String, default: '', trim: true },
    bio: { type: String, default: '', trim: true },
    logo: { type: String, default: '', trim: true },
    banner: { type: String, default: '', trim: true },
    whatsapp: { type: String, default: '', trim: true },
    phone: { type: String, default: '', trim: true },
    ...socialSchema,
    location: {
      country: { type: String, default: 'Nigeria', trim: true },
      state: { type: String, default: '', trim: true },
      city: { type: String, default: '', trim: true },
      area: { type: String, default: '', trim: true },
    },
    deliveryNote: { type: String, default: '', trim: true },
    deliveryFee: { type: Number, min: 0, default: 0 },
    /** Zero disables the free-delivery threshold. */
    freeDeliveryThreshold: { type: Number, min: 0, default: 0 },
    pickupEnabled: { type: Boolean, default: false },
    pickupAddress: { type: String, default: '', trim: true },
    deliveryEstimate: { type: String, default: '', trim: true },
    deliveryZones: {
      type: [{
        states: { type: [String], default: [] },
        fee: { type: Number, min: 0, default: 0 },
      }],
      default: [],
    },
    returnPolicy: { type: String, default: '', trim: true },
    paused: { type: Boolean, default: false },
    pauseNote: { type: String, default: '', trim: true, maxlength: 300 },
    recoveryEnabled: { type: Boolean, default: true },
    recoveryDelayHours: { type: Number, min: 1, max: 168, default: 2 },
    reviewRequestEnabled: { type: Boolean, default: true },
    reviewRequestDelayDays: { type: Number, min: 1, max: 30, default: 3 },
    lowStockAlertsEnabled: { type: Boolean, default: true },
    autoPublish: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['draft', 'published', 'suspended'],
      default: 'draft',
      index: true,
    },
    /**
     * Denormalised count of published listings with stock > 0. Kept current
     * by the store repositories so the directory can filter cheaply.
     */
    inStockCount: { type: Number, min: 0, default: 0, index: true },
    suspendedAt: { type: Date, default: null },
    suspensionReason: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'stores' },
);

const storeVariantMediaSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['image', 'video'], default: 'image' },
    url: { type: String, required: true, trim: true },
    thumbnailUrl: { type: String, default: '', trim: true },
    width: { type: Number, default: null },
    height: { type: Number, default: null },
    duration: { type: Number, default: null },
    order: { type: Number, default: 0 },
  },
  { _id: false },
);

const storeVariantSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 80 },
    value: { type: String, required: true, trim: true, maxlength: 60 },
    value2: { type: String, default: '', trim: true, maxlength: 60 },
    price: { type: Number, min: 0, default: 0 },
    compareAtPrice: { type: Number, min: 0, default: 0 },
    stock: { type: Number, min: 0, default: 0 },
    soldCount: { type: Number, min: 0, default: 0 },
    media: { type: [storeVariantMediaSchema], default: [] },
  },
  { _id: false },
);

const storeProductSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    supplierType: {
      type: String,
      enum: ['platform', 'partner'],
      default: 'platform',
      index: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      default: null,
      index: true,
    },
    supplierName: { type: String, trim: true, default: '' },
    supplierNetPrice: { type: Number, min: 0, default: 0 },
    grossWholesalePrice: { type: Number, min: 0, default: 0 },
    platformMargin: { type: Number, min: 0, default: 0 },
    fulfilmentMode: {
      type: String,
      enum: ['store', 'supplier_drop_ship'],
      default: 'store',
    },
    name: { type: String, required: true, trim: true },
    image: { type: String, default: '', trim: true },
    images: { type: [String], default: [] },
    media: { type: [mongoose.Schema.Types.Mixed], default: [] },
    category: { type: String, default: 'Essentials', trim: true },
    shortDesc: { type: String, default: '', trim: true },
    description: { type: String, default: '', trim: true },
    retailPrice: { type: Number, min: 0, default: 0 },
    /** Optional "was" price for a simple storefront sale. */
    compareAtPrice: { type: Number, min: 0, default: 0 },
    /** One or two option dimensions (Size, Shade, Colour, etc.). */
    optionName: { type: String, default: '', trim: true, maxlength: 40 },
    optionName2: { type: String, default: '', trim: true, maxlength: 40 },
    variants: { type: [storeVariantSchema], default: [] },
    stock: { type: Number, min: 0, default: 0 },
    lowStockThreshold: { type: Number, min: 0, default: 5 },
    lowStockNotifiedAt: { type: Date, default: null },
    soldCount: { type: Number, min: 0, default: 0 },
    ratingAvg: { type: Number, min: 0, max: 5, default: 0 },
    ratingCount: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: ['draft', 'published', 'paused'],
      default: 'draft',
      index: true,
    },
  },
  { timestamps: true, collection: 'store_products' },
);

const storeInventorySchema = new mongoose.Schema(
  {
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    quantity: { type: Number, min: 0, default: 0 },
  },
  { timestamps: true, collection: 'store_inventory' },
);

const storeStockLedgerSchema = new mongoose.Schema(
  {
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      index: true,
    },
    quantity: { type: Number, required: true },
    type: {
      type: String,
      enum: ['wholesale_receipt', 'store_sale', 'store_cancel', 'adjustment'],
      required: true,
      index: true,
    },
    reference: { type: String, default: '', trim: true },
    note: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'store_stock_ledger' },
);

const storeOrderItemSchema = new mongoose.Schema(
  {
    storeProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreProduct',
      required: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
    },
    supplierType: {
      type: String,
      enum: ['platform', 'partner'],
      default: 'platform',
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      default: null,
    },
    supplierNetPriceKobo: { type: Number, min: 0, default: 0 },
    grossWholesaleKobo: { type: Number, min: 0, default: 0 },
    platformMarginKobo: { type: Number, min: 0, default: 0 },
    fulfilmentMode: {
      type: String,
      enum: ['store', 'supplier_drop_ship'],
      default: 'store',
    },
    name: { type: String, required: true, trim: true },
    image: { type: String, default: '', trim: true },
    category: { type: String, default: 'Essentials', trim: true },
    variantId: { type: String, default: '', trim: true, maxlength: 80 },
    variantLabel: { type: String, default: '', trim: true, maxlength: 60 },
    unitPriceKobo: { type: Number, min: 0, required: true },
    quantity: { type: Number, min: 1, required: true },
    lineTotalKobo: { type: Number, min: 0, required: true },
    /** True when checkout decremented the supplier's catalog stock. */
    productStockTracked: { type: Boolean, default: false },
  },
  { _id: false },
);

const storeCustomerSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    phone: { type: String, required: true, trim: true },
    phoneKey: { type: String, default: '', trim: true, index: true },
    street: { type: String, required: true, trim: true },
    city: { type: String, required: true, trim: true },
    state: { type: String, required: true, trim: true },
    country: { type: String, default: 'Nigeria', trim: true },
    note: { type: String, default: '', trim: true },
    consentToContact: { type: Boolean, default: false },
  },
  { _id: false },
);

const storeOrderEventSchema = new mongoose.Schema(
  {
    type: { type: String, required: true, trim: true },
    at: { type: Date, default: Date.now },
    note: { type: String, default: '', trim: true },
  },
  { _id: false },
);

const storeOrderSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true, index: true },
    orderNumber: { type: String, required: true, unique: true, index: true },
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    storeSlug: { type: String, required: true, trim: true },
    storeName: { type: String, required: true, trim: true },
    supplierType: {
      type: String,
      enum: ['platform', 'partner'],
      default: 'platform',
      index: true,
    },
    supplierId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      default: null,
      index: true,
    },
    supplierName: { type: String, trim: true, default: '' },
    fulfilmentMode: {
      type: String,
      enum: ['store', 'supplier_drop_ship'],
      default: 'store',
    },
    customer: { type: storeCustomerSchema, required: true },
    deliveryMethod: {
      type: String,
      enum: ['delivery', 'pickup'],
      default: 'delivery',
    },
    /** Last-touch channel captured from a shared storefront/product link. */
    shareChannel: { type: String, default: '', trim: true, maxlength: 40 },
    items: { type: [storeOrderItemSchema], default: [] },
    amounts: {
      merchandiseKobo: { type: Number, min: 0, default: 0 },
      deliveryKobo: { type: Number, min: 0, default: 0 },
      totalKobo: { type: Number, min: 0, default: 0 },
      serviceFeeKobo: { type: Number, min: 0, default: 0 },
      serviceFeePercent: { type: Number, min: 0, default: 0 },
      paymentFeeKobo: { type: Number, min: 0, default: 0 },
      /** New orders keep the quoted partner margin; platform absorbs fee variance. */
      paymentFeePolicy: {
        type: String,
        enum: ['platform', 'partner'],
        default: 'partner',
      },
      partnerPendingKobo: { type: Number, min: 0, default: 0 },
      supplierAmountKobo: { type: Number, min: 0, default: 0 },
      platformMarginKobo: { type: Number, min: 0, default: 0 },
      resellerMarginKobo: { type: Number, min: 0, default: 0 },
    },
    payment: {
      provider: { type: String, default: 'paystack', trim: true },
      status: {
        type: String,
        enum: ['pending', 'paid', 'failed', 'refunded'],
        default: 'pending',
        index: true,
      },
      reference: { type: String, default: '', trim: true, index: true },
      authorizationUrl: { type: String, default: '', trim: true },
      accessCode: { type: String, default: '', trim: true },
      paidAt: { type: Date, default: null },
      channel: { type: String, default: '', trim: true },
      currency: { type: String, default: 'NGN', trim: true },
      gatewayResponse: { type: String, default: '', trim: true },
    },
    status: {
      type: String,
      enum: ['pending_payment', 'paid', 'processing', 'shipped', 'delivered', 'cancelled', 'refunded'],
      default: 'pending_payment',
      index: true,
    },
    /** Store sales are reseller-margin only; commission accrual is explicit opt-in. */
    commissionPolicy: {
      type: String,
      enum: ['none', 'store-referral'],
      default: 'none',
      index: true,
    },
    stockReserved: { type: Boolean, default: false },
    stockReleased: { type: Boolean, default: false },
    expiresAt: { type: Date, default: null, index: true },
    paidAt: { type: Date, default: null },
    processingAt: { type: Date, default: null },    shippedAt: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    cancelledAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null },
    refundReference: { type: String, default: '', trim: true },
    refundReason: { type: String, default: '', trim: true, maxlength: 500 },
    reviewRequestSentAt: { type: Date, default: null },
    settledAt: { type: Date, default: null },
    escrow: {
      status: {
        type: String,
        enum: ['none', 'held', 'released', 'refunded'],
        default: 'none',
        index: true,
      },
      releaseAt: { type: Date, default: null },
      releasedAt: { type: Date, default: null },
    },
    fulfilment: {
      courier: { type: String, default: '', trim: true },
      trackingNumber: { type: String, default: '', trim: true },
      trackingUrl: { type: String, default: '', trim: true },
      note: { type: String, default: '', trim: true },
    },
    events: { type: [storeOrderEventSchema], default: [] },
  },
  { timestamps: true, collection: 'store_orders' },
);

/**
 * Store customer lead — one row per partner + normalized phone.
 * Created when a shopper reaches checkout, then enriched when payment is
 * confirmed. This is the partner's CRM view of store buyers, separate from
 * the prospect pipeline (which is for non-buying leads).
 */
const storeCustomerLeadSchema = new mongoose.Schema(
  {
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', default: null },
    phoneKey: { type: String, required: true, trim: true, index: true },
    name: { type: String, default: '', trim: true },
    email: { type: String, default: '', lowercase: true, trim: true },
    phone: { type: String, default: '', trim: true },
    street: { type: String, default: '', trim: true },
    city: { type: String, default: '', trim: true },
    state: { type: String, default: '', trim: true },
    country: { type: String, default: 'Nigeria', trim: true },
    note: { type: String, default: '', trim: true },
    consentToContact: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['New', 'Contacted', 'Qualified', 'Converted', 'Closed'],
      default: 'New',
      index: true,
    },
    partnerNotes: { type: String, default: '', trim: true, maxlength: 2000 },
    tags: { type: [String], default: [] },
    checkoutCount: { type: Number, default: 0, min: 0 },
    paidOrders: { type: Number, default: 0, min: 0 },
    refundedOrders: { type: Number, default: 0, min: 0 },
    totalSpentKobo: { type: Number, default: 0, min: 0 },
    firstSeenAt: { type: Date, default: Date.now },
    lastCheckoutAt: { type: Date, default: Date.now },
    lastPaidAt: { type: Date, default: null },
    lastOutreachAt: { type: Date, default: null, index: true },
    lastOutreachChannel: { type: String, default: '', trim: true, maxlength: 20 },
    outreachCount: { type: Number, default: 0, min: 0 },
    recoverySentFor: { type: Date, default: null },
    recoverySentAt: { type: Date, default: null },
    recoveredAt: { type: Date, default: null },
    /** Lightweight CRM conversation log; not a real-time chat transcript. */
    communications: {
      type: [{
        channel: {
          type: String,
          enum: ['whatsapp', 'email', 'call', 'note'],
          default: 'note',
        },
        outcome: {
          type: String,
          enum: ['connected', 'no_answer', 'interested', 'ordered', 'not_interested', 'other'],
          default: 'other',
        },
        note: { type: String, default: '', trim: true, maxlength: 500 },
        at: { type: Date, default: Date.now },
      }],
      default: [],
    },
  },
  { timestamps: true, collection: 'store_customer_leads' },
);

storeCustomerLeadSchema.index({ partnerId: 1, phoneKey: 1 }, { unique: true });
storeCustomerLeadSchema.index({ partnerId: 1, lastCheckoutAt: -1 });
storeCustomerLeadSchema.index({ partnerId: 1, status: 1, lastCheckoutAt: -1 });

const storeAnalyticsEventSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
        'store_view',
        'product_view',
        'add_to_cart',
        'checkout_started',
        'share_click',
        'whatsapp_click',
      ],
      required: true,
      index: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreProduct',
      default: null,
      index: true,
    },
    sessionKey: { type: String, default: '', trim: true, maxlength: 80, index: true },
    channel: { type: String, default: '', trim: true, maxlength: 40 },
    referrer: { type: String, default: '', trim: true, maxlength: 500 },
    path: { type: String, default: '', trim: true, maxlength: 300 },
    createdAt: { type: Date, default: Date.now, index: true },
  },
  { timestamps: false, collection: 'store_analytics_events' },
);

storeAnalyticsEventSchema.index({ storeId: 1, createdAt: -1, type: 1 });
storeAnalyticsEventSchema.index({ productId: 1, createdAt: -1, type: 1 });

const storeReviewSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    storeProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreProduct',
      required: true,
      index: true,
    },
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreOrder',
      required: true,
      index: true,
    },
    customerName: { type: String, default: '', trim: true, maxlength: 80 },
    productName: { type: String, default: '', trim: true, maxlength: 160 },
    productImage: { type: String, default: '', trim: true, maxlength: 500 },
    media: { type: [storeVariantMediaSchema], default: [] },
    rating: { type: Number, min: 1, max: 5, required: true },
    title: { type: String, default: '', trim: true, maxlength: 120 },
    body: { type: String, default: '', trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['approved', 'hidden'],
      default: 'approved',
      index: true,
    },
    partnerReply: {
      body: { type: String, default: '', trim: true, maxlength: 800 },
      repliedAt: { type: Date, default: null },
    },
    hiddenReason: { type: String, default: '', trim: true, maxlength: 300 },
    moderatedAt: { type: Date, default: null },
    moderatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'partner', default: null },
  },
  { timestamps: true, collection: 'store_reviews' },
);

storeReviewSchema.index({ orderId: 1, storeProductId: 1 }, { unique: true });
storeReviewSchema.index({ storeProductId: 1, status: 1, createdAt: -1 });

const storeQuestionSchema = new mongoose.Schema(
  {
    storeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Store',
      required: true,
      index: true,
    },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    storeProductId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreProduct',
      required: true,
      index: true,
    },
    productName: { type: String, default: '', trim: true, maxlength: 160 },
    productImage: { type: String, default: '', trim: true, maxlength: 500 },
    customerName: { type: String, default: '', trim: true, maxlength: 80 },
    customerEmail: { type: String, default: '', lowercase: true, trim: true, maxlength: 254 },
    question: { type: String, required: true, trim: true, maxlength: 500 },
    answer: { type: String, default: '', trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['pending', 'answered', 'hidden'],
      default: 'pending',
      index: true,
    },
    answeredAt: { type: Date, default: null },
    answeredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'partner', default: null },
  },
  { timestamps: true, collection: 'store_questions' },
);

storeQuestionSchema.index({ storeProductId: 1, status: 1, createdAt: -1 });
storeQuestionSchema.index({ partnerId: 1, status: 1, createdAt: -1 });

const storeEscrowLedgerSchema = new mongoose.Schema(
  {
    orderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'StoreOrder',
      required: true,
      index: true,
    },
    reference: { type: String, required: true, trim: true, index: true },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'partner',
      required: true,
      index: true,
    },
    type: {
      type: String,
      enum: [
      'customer_payment',
      'service_fee',
      'payment_fee',
      'partner_pending',
      'partner_release',
      'supplier_pending',
      'supplier_release',
      'platform_margin',
      'refund',
    ],
      required: true,
    },
    amountKobo: { type: Number, required: true },
    status: {
      type: String,
      enum: ['posted', 'released', 'void'],
      default: 'posted',
    },
    note: { type: String, default: '', trim: true },
  },
  { timestamps: true, collection: 'store_escrow_ledger' },
);

const storeReturnRequestSchema = new mongoose.Schema(
  {
    storeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Store', required: true, index: true },
    partnerId: { type: mongoose.Schema.Types.ObjectId, ref: 'partner', required: true, index: true },
    orderId: { type: mongoose.Schema.Types.ObjectId, ref: 'StoreOrder', required: true, unique: true, index: true },
    reference: { type: String, required: true, trim: true, index: true },
    orderNumber: { type: String, required: true, trim: true },
    customerEmail: { type: String, default: '', lowercase: true, trim: true },
    items: {
      type: [{
        storeProductId: { type: mongoose.Schema.Types.ObjectId, required: true },
        name: { type: String, default: '', trim: true },
        quantity: { type: Number, min: 1, required: true },
      }],
      _id: false,
    },
    reason: { type: String, required: true, trim: true, maxlength: 160 },
    note: { type: String, default: '', trim: true, maxlength: 1000 },
    status: {
      type: String,
      enum: ['requested', 'approved', 'rejected', 'received', 'refunded', 'cancelled'],
      default: 'requested',
      index: true,
    },
    decidedAt: { type: Date, default: null },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'partner', default: null },
    receivedAt: { type: Date, default: null },
    refundedAt: { type: Date, default: null },
    refundReference: { type: String, default: '', trim: true },
    adminNote: { type: String, default: '', trim: true, maxlength: 1000 },
  },
  { timestamps: true, collection: 'store_return_requests' },
);

const platformSettingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, trim: true, default: 'store' },
    storeServiceFeePercent: { type: Number, min: 0, max: 20, default: 2 },
    storeEscrowHoldDays: { type: Number, min: 0, max: 60, default: 7 },
    storeAutoDeliverDays: { type: Number, min: 0, max: 60, default: 10 },
    storeReturnWindowDays: { type: Number, min: 0, max: 60, default: 7 },
  },
  { timestamps: true, collection: 'platform_settings' },
);

storeProductSchema.index({ storeId: 1, productId: 1 }, { unique: true });
storeProductSchema.index({ storeId: 1, status: 1, createdAt: -1 });
storeInventorySchema.index({ partnerId: 1, productId: 1 }, { unique: true });
storeStockLedgerSchema.index({ partnerId: 1, createdAt: -1 });
platformSettingSchema.index({ key: 1 }, { unique: true });
storeOrderSchema.index({ partnerId: 1, createdAt: -1 });
storeOrderSchema.index({ storeId: 1, createdAt: -1 });
storeOrderSchema.index({ createdAt: -1 });
storeOrderSchema.index({ status: 1, expiresAt: 1 });
storeOrderSchema.index({ status: 1, 'escrow.status': 1, 'escrow.releaseAt': 1 });
storeEscrowLedgerSchema.index({ orderId: 1, type: 1 }, { unique: true });
storeEscrowLedgerSchema.index({ partnerId: 1, createdAt: -1 });

export const StoreModel = mongoose.models.Store || mongoose.model('Store', storeSchema);
export const StoreProductModel =
  mongoose.models.StoreProduct || mongoose.model('StoreProduct', storeProductSchema);
export const StoreInventoryModel =
  mongoose.models.StoreInventory || mongoose.model('StoreInventory', storeInventorySchema);
export const StoreStockLedgerModel =
  mongoose.models.StoreStockLedger || mongoose.model('StoreStockLedger', storeStockLedgerSchema);
export const StoreOrderModel =
  mongoose.models.StoreOrder || mongoose.model('StoreOrder', storeOrderSchema);
export const StoreReturnRequestModel =
  mongoose.models.StoreReturnRequest || mongoose.model('StoreReturnRequest', storeReturnRequestSchema);
export const StoreCustomerLeadModel =
  mongoose.models.StoreCustomerLead || mongoose.model('StoreCustomerLead', storeCustomerLeadSchema);
export const StoreEscrowLedgerModel =
  mongoose.models.StoreEscrowLedger || mongoose.model('StoreEscrowLedger', storeEscrowLedgerSchema);
export const PlatformSettingModel =
  mongoose.models.PlatformSetting || mongoose.model('PlatformSetting', platformSettingSchema);
export const StoreAnalyticsEventModel =
  mongoose.models.StoreAnalyticsEvent
  || mongoose.model('StoreAnalyticsEvent', storeAnalyticsEventSchema);
export const StoreReviewModel =
  mongoose.models.StoreReview || mongoose.model('StoreReview', storeReviewSchema);
export const StoreQuestionModel =
  mongoose.models.StoreQuestion || mongoose.model('StoreQuestion', storeQuestionSchema);
