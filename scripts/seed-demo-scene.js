import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { ProductModel } from '../src/apps/product/models/product.model.js';
import { ProspectModel } from '../src/apps/prospect/models/prospect.model.js';
import { TransactionModel } from '../src/apps/transaction/models/transaction.model.js';
import {
  StoreModel,
  StoreProductModel,
  StoreInventoryModel,
  StoreStockLedgerModel,
  StoreOrderModel,
  StoreEscrowLedgerModel,
  StoreCustomerLeadModel,
  PlatformSettingModel,
} from '../src/modules/stores/infrastructure/Store.models.js';
import {
  GrowthCommissionModel,
  MentorBonusModel,
} from '../src/modules/compensation/infrastructure/Compensation.models.js';
import { PostModel, CommentModel } from '../src/modules/community/infrastructure/Community.mongo.repository.js';
import { StoredNotificationModel } from '../src/modules/notifications/infrastructure/StoredNotifications.mongo.repository.js';
import { GoalModel } from '../src/modules/goals/infrastructure/Goals.mongo.repository.js';
import {
  TrainingCourseModel,
  TrainingLessonModel,
  TrainingProgressModel,
} from '../src/modules/training/infrastructure/Training.models.js';

const database = String(process.env.MONGODB_DATABASE ?? '').trim();
if (!/e2e|test|demo/i.test(database)) {
  console.error(`Refusing to seed "${database || '(empty database)'}" — database name must contain e2e, test or demo.`);
  process.exit(2);
}

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME ?? '')}:${encodeURIComponent(process.env.MONGODB_PASSWORD ?? '')}@${process.env.MONGODB_HOST ?? 'cluster0.ab5nviz.mongodb.net'}/${database}?retryWrites=true&w=majority`;

const oid = () => new mongoose.Types.ObjectId();
const daysAgo = (n) => new Date(Date.now() - n * 24 * 60 * 60 * 1000);
const daysAhead = (n) => new Date(Date.now() + n * 24 * 60 * 60 * 1000);
const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const monthEnd = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 23, 59, 59);

await mongoose.connect(uri);
console.log(`[seed-demo-scene] connected to ${mongoose.connection.name}`);

const ada = await PartnersModel.findOne({ email: { $in: ['qa.upline@marketspase.test', 'ada@marketspase.test'] } });
if (!ada) {
  console.error('qa.upline@marketspase.test not found — run seed-qa-accounts first.');
  process.exit(2);
}

const password = await bcrypt.hash('DemoPartner!2345', 10);
const downlineSeed = [
  { email: 'tunde.bello@marketspase.test', username: 'tundeb', name: 'Tunde', surname: 'Bello', phone: '08031234568', state: 'partner', rank: 'Partner' },
  { email: 'fola.yusuf@marketspase.test', username: 'folay', name: 'Fola', surname: 'Yusuf', phone: '08031234569', state: 'partner', rank: 'Builder' },
  { email: 'chinedu.nwosu@marketspase.test', username: 'chinedun', name: 'Chinedu', surname: 'Nwosu', phone: '08031234570', state: 'member', rank: 'Partner' },
];

const downline = [];
for (const row of downlineSeed) {
  const doc = await PartnersModel.findOneAndUpdate(
    { email: row.email },
    {
      $set: {
        username: row.username,
        name: row.name,
        surname: row.surname,
        email: row.email,
        phone: row.phone,
        password,
        role: 'User',
        status: true,
        emailVerified: true,
        emailVerifiedAt: daysAgo(20),
        tnc: true,
        accountState: row.state,
        kycStatus: 'verified',
        kycVerifiedAt: daysAgo(18),
        activatedAt: row.state === 'partner' ? daysAgo(16) : null,
        activationTier: row.state === 'partner' ? 'essential' : null,
        commissionRank: row.rank,
        commissionRankSource: 'admin',
        commissionRankReason: 'Demo scene',
        balance: row.state === 'partner' ? 45000 : 0,
        bonusBalance: 0,
        partnerOf: ada._id,
        systemOwned: false,
        bio: row.state === 'partner' ? 'Building a simple, product-first business with MarketSpase.' : 'Learning the basics and preparing to activate.',
        jobTitle: row.state === 'partner' ? 'Partner' : 'Member',
        hobby: ['Reading', 'Music'],
        skill: ['Follow-up', 'Products'],
        address: { street: '12 Allen Avenue', city: 'Ikeja', state: 'Lagos', country: 'Nigeria' },
        mentorContactPreference: 'in_app',
        mentorContactPreferenceUpdatedAt: daysAgo(10),
        lastSeenAt: daysAgo(1),
        lastLoginAt: daysAgo(1),
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  downline.push(doc);
}

await PartnersModel.findByIdAndUpdate(ada._id, {
  $set: {
    username: 'adaobi',
    name: 'Ada',
    surname: 'Obi',
    email: 'ada@marketspase.test',
    phone: '08031234567',
    address: { street: '12 Allen Avenue', city: 'Ikeja', state: 'Lagos', country: 'Nigeria' },
    bio: 'I help everyday people start a flexible online business with mentorship, training, and products people reorder.',
    profileImage: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80',
    jobTitle: 'Wellness coach & mentor',
    educationBackground: 'B.Sc., B.A., B.Eng.',
    hobby: ['Reading', 'Music', 'Fitness'],
    skill: ['Sales', 'Mentoring', 'Content', 'Follow-up'],
    dobDatePicker: '1994-03-12',
    accountState: 'partner',
    kycStatus: 'verified',
    kycVerifiedAt: daysAgo(24),
    emailVerified: true,
    emailVerifiedAt: daysAgo(30),
    activatedAt: daysAgo(25),
    activationTier: 'signature',
    commissionRank: 'Leader',
    commissionRankSource: 'admin',
    commissionRankReason: 'Demo scene',
    balance: 185000,
    bonusBalance: 5000,
    visits: 128,
    mentorContactPreference: 'in_app',
    mentorContactPreferenceUpdatedAt: daysAgo(12),
    lastSeenAt: new Date(),
    lastLoginAt: new Date(),
    storeSlug: 'ada-wellness',
    headline: 'Build a flexible business with a mentor you trust.',
    subHeadline: 'Mentorship, training, and products people reorder — with a simple path to your first customer.',
    heroBadge: 'MarketSpase Partner',
    businessTagline: 'Everyday wellness, delivered with support.',
    aboutStory: 'I started part-time, learned the system, and now help people take the same small steps with real support. No hype, no guarantees — just products, follow-up, and a team that shows up.',
    achievements: 'Builder rank · 3 activated partners · First store sale',
    inviteNote: 'Mention my name on the form so I can personally welcome you.',
    opportunityPoints: ['Personal mentorship on WhatsApp', 'Weekly online business showcase', 'Products people reorder'],
    testimonial: 'The weekly showcase gave me a simple way to start. My mentor helped me take the first step.',
    whatsappCtaText: 'Chat with me on WhatsApp',
    displayPhone: '0803 123 4567',
    displayEmail: 'ada@marketspase.test',
    locationDisplay: 'Lagos, Nigeria',
    facebookPage: 'https://facebook.com/marketspase',
    instagramPage: 'https://instagram.com/marketspase',
    tiktokPage: '',
    linkedinPage: '',
    twitterPage: '',
    youtubePage: '',
    visits: 128,
  },
});

// Clean previous demo scene for this partner.
await Promise.all([
  ProductModel.deleteMany({ sku: { $regex: '^DEMO-' } }),
  StoreModel.deleteMany({ partnerId: ada._id }),
  StoreProductModel.deleteMany({ partnerId: ada._id }),
  StoreInventoryModel.deleteMany({ partnerId: ada._id }),
  StoreStockLedgerModel.deleteMany({ partnerId: ada._id }),
  StoreOrderModel.deleteMany({ partnerId: ada._id }),
  StoreEscrowLedgerModel.deleteMany({ partnerId: ada._id }),
  StoreCustomerLeadModel.deleteMany({ partnerId: ada._id }),
  ProspectModel.deleteMany({ partnerId: ada._id }),
  TransactionModel.deleteMany({ partnerId: ada._id }),
  GrowthCommissionModel.deleteMany({ earnerId: ada._id }),
  MentorBonusModel.deleteMany({ mentorId: ada._id }),
  PostModel.deleteMany({ authorId: { $in: [ada._id, ...downline.map((d) => d._id)] } }),
  StoredNotificationModel.deleteMany({ recipientId: ada._id }),
  GoalModel.deleteMany({ partnerId: ada._id }),
  TrainingProgressModel.deleteMany({ partnerId: ada._id }),
]);

const productSeed = [
  {
    sku: 'DEMO-H2OS-LUXE', name: 'H2Os Luxe', category: 'Wellness tech', price: 450000, partnerPrice: 325000, retailPrice: 450000,
    img: '/img/products/h2os-main.jpeg', gallery: ['/img/products/h2os-main.jpeg', '/img/products/h2os-type.jpeg', '/img/products/h2os-pics.jpeg'],
    shortDesc: 'Portable 320ml hydrogen water bottle with dual 5/10-minute modes and OLED display.',
    desc: 'A premium portable hydrogen water bottle for everyday wellness. Built for a simple hydration ritual at home, in the office, or while travelling.',
    benefits: ['320ml portable bottle', '5-minute and 10-minute modes', 'OLED touch display', 'Food-grade Tritan body'],
    howToUse: 'Fill with clean drinking water, choose a mode, and let the cycle finish. Drink fresh and follow the care guide.',
    deliveryNote: 'Nationwide delivery. Dispatch confirmed at checkout.',
    featured: true, stock: 40, sortOrder: 1,
  },
  {
    sku: 'DEMO-H2OS-MINI', name: 'H2Os Mini', category: 'Wellness tech', price: 280000, partnerPrice: 205000, retailPrice: 280000,
    img: '/img/products/h2os-type.jpeg', gallery: ['/img/products/h2os-type.jpeg', '/img/products/h2os-main.jpeg'],
    shortDesc: 'Compact hydrogen water bottle for a simple daily routine.',
    desc: 'A smaller, travel-friendly hydrogen water bottle for everyday hydration.',
    benefits: ['Compact and portable', 'Simple one-button operation', 'Rechargeable', 'Easy to clean'],
    howToUse: 'Fill, start the cycle, and drink fresh. Follow the care guide.',
    deliveryNote: 'Nationwide delivery.',
    featured: false, stock: 25, sortOrder: 2,
  },
  {
    sku: 'DEMO-WELLNESS-BUNDLE', name: 'Wellness Bundle', category: 'Bundles', price: 720000, partnerPrice: 540000, retailPrice: 720000,
    img: '/img/products/h2os-pics.jpeg', gallery: ['/img/products/h2os-pics.jpeg'],
    shortDesc: 'Two bottles and a travel case for a complete wellness routine.',
    desc: 'A complete bundle for customers who want one bottle at home and one on the go.',
    benefits: ['Two H2Os bottles', 'Travel case', 'Gift-ready packaging', 'One simple routine'],
    howToUse: 'Use one bottle at home and one while travelling. Follow the care guide.',
    deliveryNote: 'Nationwide delivery.',
    featured: false, stock: 12, sortOrder: 3,
  },
  {
    sku: 'DEMO-TRAVEL-KIT', name: 'Travel Kit', category: 'Accessories', price: 195000, partnerPrice: 140000, retailPrice: 195000,
    img: '/img/products/h2os-electronics.jpeg', gallery: ['/img/products/h2os-electronics.jpeg'],
    shortDesc: 'Carry case, cleaning kit, and travel pouch for your H2Os bottle.',
    desc: 'Keep your bottle protected and your routine simple while travelling.',
    benefits: ['Protective carry case', 'Cleaning kit', 'Travel pouch', 'Easy to pack'],
    howToUse: 'Pack the bottle in the case and use the cleaning kit as directed.',
    deliveryNote: 'Nationwide delivery.',
    featured: false, stock: 18, sortOrder: 4,
  },
];

const products = [];
for (const p of productSeed) {
  const doc = await ProductModel.create({
    ...p,
    status: 'active',
    commissionable: true,
    pricingMode: 'resale',
    publishedAt: daysAgo(20),
    media: p.gallery.map((url, i) => ({ type: 'image', url, order: i })),
    costBreakdown: { landedCost: Math.round(p.partnerPrice * 0.8), totalCostPerUnit: Math.round(p.partnerPrice * 0.8) },
  });
  products.push(doc);
}

const store = await StoreModel.create({
  partnerId: ada._id,
  slug: 'ada-wellness',
  name: "Ada's Wellness Store",
  tagline: 'Everyday wellness, delivered with support.',
  bio: 'A small shop for everyday wellness. Products are shipped nationwide, with clear delivery and return terms.',
  banner: '/img/products/demo-banner.png',
  logo: '',
  whatsapp: '08031234567',
  phone: '08031234567',
  instagram: 'https://instagram.com/marketspase',
  tiktok: '',
  facebook: 'https://facebook.com/marketspase',
  x: '',
  youtube: '',
  deliveryNote: 'Delivery is arranged after checkout. Lagos orders usually arrive in 1–3 business days; other states in 3–7 business days.',
  deliveryFee: 2000,
  returnPolicy: 'Returns are accepted within 7 days for unused items in original packaging. Contact support with your order number.',
  autoPublish: true,
  status: 'published',
  inStockCount: products.length,
});

const storeProducts = [];
for (let i = 0; i < products.length; i++) {
  const p = products[i];
  const sp = await StoreProductModel.create({
    storeId: store._id,
    partnerId: ada._id,
    productId: p._id,
    name: p.name,
    image: p.img,
    images: p.gallery,
    category: p.category,
    shortDesc: p.shortDesc,
    description: p.desc,
    retailPrice: p.retailPrice,
    stock: p.stock,
    soldCount: i === 0 ? 3 : 0,
    status: 'published',
  });
  storeProducts.push(sp);
  await StoreInventoryModel.create({ partnerId: ada._id, productId: p._id, quantity: p.stock });
  await StoreStockLedgerModel.create({
    partnerId: ada._id,
    productId: p._id,
    quantity: p.stock,
    type: 'wholesale_receipt',
    reference: `DEMO-RCPT-${i + 1}`,
    note: 'Demo opening stock',
  });
}

await PlatformSettingModel.findOneAndUpdate(
  { key: 'store' },
  { $setOnInsert: { storeServiceFeePercent: 2, storeEscrowHoldDays: 7, storeAutoDeliverDays: 10, storeReturnWindowDays: 7 } },
  { upsert: true },
);

const customer = {
  name: 'Bisi Adeyemi',
  email: 'bisi.adeyemi@example.com',
  phone: '08039876543',
  phoneKey: '2348039876543',
  street: '8 Opebi Road',
  city: 'Ikeja',
  state: 'Lagos',
  country: 'Nigeria',
  consentToContact: true,
};
const unitPriceKobo = storeProducts[0].retailPrice * 100;
const orderTotalKobo = unitPriceKobo + 200000;
const order = await StoreOrderModel.create({
  reference: 'DEMO-ORDER-1042',
  orderNumber: 'MS-1042',
  storeId: store._id,
  partnerId: ada._id,
  storeSlug: store.slug,
  storeName: store.name,
  customer,
  items: [{
    storeProductId: storeProducts[0]._id,
    productId: products[0]._id,
    name: products[0].name,
    image: products[0].img,
    category: products[0].category,
    unitPriceKobo,
    quantity: 1,
    lineTotalKobo: unitPriceKobo,
  }],
  amounts: {
    merchandiseKobo: unitPriceKobo,
    deliveryKobo: 200000,
    totalKobo: orderTotalKobo,
    serviceFeeKobo: Math.round(unitPriceKobo * 0.02),
    serviceFeePercent: 2,
    paymentFeeKobo: Math.round(orderTotalKobo * 0.015),
    partnerPendingKobo: orderTotalKobo - 200000 - Math.round(unitPriceKobo * 0.02) - Math.round(orderTotalKobo * 0.015),
  },
  payment: { provider: 'paystack', status: 'paid', reference: 'DEMO-PAY-1042', paidAt: daysAgo(4), channel: 'card', currency: 'NGN', gatewayResponse: 'Approved' },
  status: 'delivered',
  stockReserved: true,
  paidAt: daysAgo(4),
  processingAt: daysAgo(4),
  shippedAt: daysAgo(3),
  deliveredAt: daysAgo(2),
  settledAt: daysAgo(1),
  escrow: { status: 'released', releaseAt: daysAgo(1), releasedAt: daysAgo(1) },
  fulfilment: { courier: 'GIG Logistics', trackingNumber: 'GIG-8842-LAG', trackingUrl: '', note: '' },
  events: [
    { type: 'paid', at: daysAgo(4), note: 'Payment confirmed' },
    { type: 'shipped', at: daysAgo(3), note: 'Handed to courier' },
    { type: 'delivered', at: daysAgo(2), note: 'Delivered' },
  ],
});

await StoreEscrowLedgerModel.create([
  { orderId: order._id, reference: order.reference, partnerId: ada._id, type: 'customer_payment', amountKobo: orderTotalKobo, status: 'posted', note: 'Demo customer payment' },
  { orderId: order._id, reference: order.reference, partnerId: ada._id, type: 'partner_pending', amountKobo: order.amounts.partnerPendingKobo, status: 'posted', note: 'Demo partner pending' },
  { orderId: order._id, reference: order.reference, partnerId: ada._id, type: 'partner_release', amountKobo: order.amounts.partnerPendingKobo, status: 'released', note: 'Demo escrow release' },
]);

await StoreCustomerLeadModel.create({
  partnerId: ada._id,
  storeId: store._id,
  phoneKey: customer.phoneKey,
  name: customer.name,
  email: customer.email,
  phone: customer.phone,
  street: customer.street,
  city: customer.city,
  state: customer.state,
  country: customer.country,
  consentToContact: true,
  status: 'Converted',
  checkoutCount: 1,
  paidOrders: 1,
  totalSpentKobo: orderTotalKobo,
  firstSeenAt: daysAgo(5),
  lastCheckoutAt: daysAgo(4),
  lastPaidAt: daysAgo(4),
});

const prospects = [
  ['Tolu', 'Adebayo', '08034567890', 'Referral', 'Interested', 2, 'Wants the product page and a follow-up on Thursday.'],
  ['Ngozi', 'Eze', '08034567891', 'Instagram', 'Contacted', 5, 'Asked about the wellness bundle. Follow up with the guide.'],
  ['Emeka', 'Obi', '08034567892', 'Friend', 'New', 1, 'New lead from a WhatsApp conversation.'],
  ['Aisha', 'Bello', '08034567893', 'Church', 'In Negotiation', 4, 'Comparing the bundle with the single bottle.'],
  ['Femi', 'Ogun', '08034567894', 'Referral', 'Converted', 8, 'Signed up after the showcase.'],
  ['Grace', 'Musa', '08034567895', 'Neighbour', 'Contacted', 6, 'Asked for a call next week.'],
];
for (const [name, surname, phone, source, stage, days, note] of prospects) {
  await ProspectModel.create({
    prospectName: name,
    prospectSurname: surname,
    prospectPhone: phone,
    prospectEmail: `${name.toLowerCase()}.${surname.toLowerCase()}@example.com`,
    prospectSource: source,
    relationship: source === 'Church' ? 'Church' : source === 'Referral' ? 'Referral' : source === 'Friend' ? 'Friend' : 'Other',
    priority: stage === 'Interested' || stage === 'In Negotiation' ? 'high' : 'normal',
    consentToContact: true,
    notes: note,
    partnerId: ada._id,
    status: {
      name: stage === 'New' ? 'New Prospect' : stage,
      stage,
      status: stage === 'Converted' ? 'Closed' : 'Open',
      stageEnteredAt: daysAgo(days),
      expectedDecisionDate: stage === 'In Negotiation' ? daysAhead(3) : undefined,
    },
    stageHistory: [{ from: 'New', to: stage, at: daysAgo(days), by: String(ada._id), byName: 'Ada Obi' }],
    communications: [{
      date: daysAgo(days),
      type: 'whatsapp',
      description: note,
      followUpAction: stage === 'Converted' ? 'Welcome and onboard' : 'Send the product page',
      topicsDiscussed: ['Product', 'Business'],
      interestLevel: stage === 'New' ? 'cold' : stage === 'Interested' || stage === 'In Negotiation' ? 'hot' : 'warm',
      outcome: 'Follow-up set',
      followUpDate: stage === 'Converted' ? undefined : stage === 'Contacted' ? daysAgo(1) : daysAhead(2),
      status: 'Open',
    }],
  });
}

const txSeed = [
  ['deposit', 50000, 'Deposit from bank transfer', 12, 'success', 'DEMO-TX-001', 'in'],
  ['commission_release', 45000, 'Growth commission release', 9, 'success', 'DEMO-TX-002', 'in'],
  ['bonus_credit', 5000, 'Welcome bonus credit', 20, 'success', 'DEMO-TX-003', 'in'],
  ['store_release', 30000, 'Store earnings release', 6, 'success', 'DEMO-TX-005', 'in'],
  ['withdrawal', -20000, 'Withdrawal to GTBank', 4, 'success', 'DEMO-TX-004', 'out'],
];
let running = 0;
for (const [transactionType, amount, note, days, status, reference, direction] of txSeed.slice().reverse()) {
  const before = running;
  running += amount;
  await TransactionModel.create({
    partnerId: ada._id,
    amount,
    bonusAmount: transactionType === 'bonus' ? amount : 0,
    balanceBefore: before,
    balanceAfter: running,
    reference,
    status,
    paymentMethod: transactionType === 'withdrawal' ? 'bank' : 'wallet',
    transactionType,
    direction,
    note,
    date: daysAgo(days),
  });
}

const commissionSeed = [
  ['Released', 18500, 1, 'activation', 6, 185000],
  ['Released', 12000, 2, 'activation', 12, 120000],
  ['Pending', 8500, 1, 'product', 2, 85000],
  ['Pending', 6000, 2, 'product', 4, 60000],
];
for (const [status, amount, level, saleType, days, grossMargin] of commissionSeed) {
  await GrowthCommissionModel.create({
    saleId: oid(),
    orderId: oid(),
    partnerId: downline[0]._id,
    earnerId: ada._id,
    saleType,
    level,
    rate: level === 1 ? 0.1 : 0.05,
    amount,
    grossMargin,
    rankAtAccrual: 'Leader',
    status,
    releasedAt: status === 'Released' ? daysAgo(days) : null,
    releasedBy: status === 'Released' ? ada._id : null,
    createdAt: daysAgo(days),
    updatedAt: daysAgo(days),
  });
}

await MentorBonusModel.create([
  {
    orderId: oid(), activationPartnerId: downline[0]._id, mentorId: ada._id, amount: 1200,
    dueAt: daysAgo(14), expiresAt: daysAhead(20), status: 'paid', paidAt: daysAgo(13),
    transactionReference: 'DEMO-MENTOR-001', note: 'Mentor bonus for Tunde activation',
  },
  {
    orderId: oid(), activationPartnerId: downline[1]._id, mentorId: ada._id, amount: 1200,
    dueAt: daysAhead(3), expiresAt: daysAhead(37), status: 'scheduled',
    note: 'Mentor bonus for Fola activation',
  },
]);

const announcement = await PostModel.create({
  authorId: ada._id,
  kind: 'announcement',
  title: 'Team call tonight at 7pm',
  body: 'Bring one question and one win. We will review the week and plan the next three follow-ups together.',
  scope: 'global',
  pinned: true,
  createdAt: daysAgo(1),
});
await PostModel.create({
  authorId: downline[0]._id,
  kind: 'recognition',
  title: 'Tunde closed his first customer sale',
  body: 'He shared the product page, followed up twice, and delivered. Great example of consistency.',
  scope: 'global',
  createdAt: daysAgo(2),
});
await PostModel.create({
  authorId: ada._id,
  kind: 'training',
  title: 'IPO lesson 2 is live',
  body: 'The follow-up framework is now in the Academy. Watch it before your next conversation.',
  scope: 'global',
  createdAt: daysAgo(3),
});
await PostModel.create({
  authorId: downline[1]._id,
  kind: 'event',
  title: 'Saturday training in Ikeja',
  body: '10am at the Lagos hub. Bring a prospect and one question. RSVP in the Community events page.',
  scope: 'global',
  createdAt: daysAgo(4),
});
await CommentModel.create({
  postId: announcement._id,
  authorId: downline[1]._id,
  body: 'I will be there. I have one question about the new bundle.',
  createdAt: daysAgo(1),
});

const notifications = [
  ['followup', 'high', '2 follow-ups need you today', 'Tolu and Ngozi are waiting for a reply. Open the pipeline and keep the promise.', 'pending_actions', '/dashboard/prospects/pipeline', false, 0],
  ['commission', 'medium', 'Commission released', '₦18,500 was released to your wallet from your team activity.', 'payments', '/dashboard/compensation', false, 1],
  ['recognition', 'low', 'Tunde mentioned you', 'Tunde shared a recognition post after his first customer sale.', 'favorite', '/dashboard/community/feed', true, 2],
  ['training', 'medium', 'IPO lesson 2 is ready', 'The follow-up framework is now available in the Academy.', 'school', '/dashboard/learn', false, 3],
];
for (const [category, priority, title, body, icon, link, read, days] of notifications) {
  await StoredNotificationModel.create({
    recipientId: ada._id, category, priority, title, body, icon, link,
    readAt: read ? daysAgo(days) : null,
    createdAt: daysAgo(days),
  });
}

await GoalModel.create([
  { partnerId: ada._id, title: 'First ₦300,000 store month', kind: 'sales', target: 300000, startDate: monthStart, endDate: monthEnd, status: 'active' },
  { partnerId: ada._id, title: 'Connect 3 new partners', kind: 'recruits', target: 3, startDate: monthStart, endDate: monthEnd, status: 'active' },
]);

let trainingProgress = 0;
for (const milestone of ['qsg', 'smo']) {
  const course = await TrainingCourseModel.findOne({ milestone });
  if (!course) continue;
  const lessons = await TrainingLessonModel.find({ courseId: course._id, status: 'published' }).sort({ sortOrder: 1 }).lean();
  await TrainingProgressModel.create({
    partnerId: ada._id,
    courseId: String(course._id),
    completedLessons: lessons.map((l) => String(l._id)),
    certificateAt: daysAgo(1),
    watch: Object.fromEntries(lessons.map((l) => [String(l._id), { percent: 100, seconds: l.durationSec ?? 600, updatedAt: daysAgo(2) }])),
  });
  trainingProgress += lessons.length;
}
const ipoCourse = await TrainingCourseModel.findOne({ milestone: 'ipo' });
if (ipoCourse) {
  const lessons = await TrainingLessonModel.find({ courseId: ipoCourse._id, status: 'published' }).sort({ sortOrder: 1 }).limit(2).lean();
  await TrainingProgressModel.create({
    partnerId: ada._id,
    courseId: String(ipoCourse._id),
    completedLessons: lessons.map((l) => String(l._id)),
    watch: Object.fromEntries(lessons.map((l) => [String(l._id), { percent: 100, seconds: l.durationSec ?? 600, updatedAt: daysAgo(1) }])),
  });
  trainingProgress += lessons.length;
}

console.log(JSON.stringify({
  database: mongoose.connection.name,
  partner: { id: String(ada._id), email: 'ada@marketspase.test', username: 'adaobi' },
  downline: downline.map((d) => ({ id: String(d._id), name: `${d.name} ${d.surname}`, state: d.accountState })),
  store: { id: String(store._id), slug: store.slug, products: storeProducts.length },
  order: { id: String(order._id), number: order.orderNumber, status: order.status },
  prospects: prospects.length,
  transactions: txSeed.length,
  commissions: commissionSeed.length,
  posts: 4,
  notifications: notifications.length,
  goals: 2,
  trainingProgress,
}, null, 2));

await mongoose.connection.close(false);
