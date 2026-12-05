import 'dotenv/config';
import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { TransactionModel } from '../src/apps/transaction/models/transaction.model.js';
import {
  ActivationQueueEntryModel,
} from '../src/modules/onboarding/infrastructure/Onboarding.models.js';
import {
  GrowthCampaignModel,
  PartnerAllocationModel,
} from '../src/modules/campaigns/infrastructure/Campaign.models.js';

const database = String(process.env.MONGODB_DATABASE ?? '').trim();
if (!/e2e|test|demo/i.test(database)) {
  console.error(`Refusing to seed "${database}" — database name must contain e2e, test or demo.`);
  process.exit(2);
}

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME ?? '')}:${encodeURIComponent(process.env.MONGODB_PASSWORD ?? '')}@${process.env.MONGODB_HOST ?? 'cluster0.ab5nviz.mongodb.net'}/${database}?retryWrites=true&w=majority`;

const day = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * day);
const daysAhead = (n) => new Date(Date.now() + n * day);
const timestamp = (date) => ({ createdAt: date, updatedAt: date });

await mongoose.connect(uri);
console.log(`[seed-demo-campaigns] ${mongoose.connection.name}`);

const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' });
if (!ada) {
  console.error('ada@marketspase.test not found — run seed-demo-scene first.');
  process.exit(2);
}

const demoEmail = /^demo\.campaign\./i;
const oldDemo = await PartnersModel.find({ email: demoEmail }).select('_id').lean();
const oldDemoIds = oldDemo.map((row) => row._id);

await PartnerAllocationModel.deleteMany({
  $or: [
    { ownerId: ada._id },
    { partnerId: { $in: oldDemoIds } },
  ],
});
await ActivationQueueEntryModel.deleteMany({ partnerId: { $in: oldDemoIds } });
await GrowthCampaignModel.deleteMany({ ownerId: ada._id });
await TransactionModel.deleteMany({
  partnerId: ada._id,
  $or: [
    { paymentMethod: /Growth Campaign/i },
    { reference: /^GCF-/i },
  ],
});
await PartnersModel.deleteMany({ email: demoEmail });

await PartnersModel.findByIdAndUpdate(ada._id, {
  $set: {
    username: 'adaobi',
    name: 'Ada',
    surname: 'Obi',
    email: 'ada@marketspase.test',
    phone: '08031234567',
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
    balance: 188600,
    bonusBalance: 5000,
    suspendedAt: null,
    systemOwned: false,
    partnerOf: null,
    address: {
      street: '12 Allen Avenue',
      city: 'Ikeja',
      state: 'Lagos',
      country: 'Nigeria',
    },
    storeSlug: 'ada-wellness',
    profileImage: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=400&q=80',
    lastSeenAt: new Date(),
    lastLoginAt: new Date(),
  },
});

const campaignSeed = [
  {
    key: 'lagos',
    name: 'Lagos wellness starters',
    category: 'Fitness & wellness',
    brief: 'Reach young professionals in Lagos who want a simple product-first side business. Lead with the H2Os hydration routine and the Launch Path.',
    status: 'Active',
    budget: { total: 3300, spent: 1650, refunded: 0, bonus: 0, bonusRemaining: 0 },
    flight: { startAt: daysAgo(16), endAt: null },
    capacity: { total: 6, allocated: 3, maxPerWeek: 3 },
    targetAudience: { states: ['Lagos', 'Ogun'], ageRange: 'All', gender: 'All' },
    supportQuality: 82,
    trackingCode: 'gc_demo_lagos01',
    fundingReference: 'GCF-DEMO-LAGOS',
    activatedAt: daysAgo(16),
    lastAllocatedAt: daysAgo(3),
    createdAt: daysAgo(16),
    pausedAt: null,
  },
  {
    key: 'southwest',
    name: 'South-west creators',
    category: 'Business & entrepreneurship',
    brief: 'A small test of creator-led signups across Oyo, Osun and Lagos. Keep the weekly cap low while we learn what the ads produce.',
    status: 'Paused',
    budget: { total: 2200, spent: 550, refunded: 0, bonus: 0, bonusRemaining: 0 },
    flight: { startAt: daysAgo(42), endAt: null },
    capacity: { total: 4, allocated: 1, maxPerWeek: 1 },
    targetAudience: { states: ['Oyo', 'Osun', 'Lagos'], ageRange: 'All', gender: 'All' },
    supportQuality: 76,
    trackingCode: 'gc_demo_sw02',
    fundingReference: 'GCF-DEMO-SW',
    activatedAt: daysAgo(42),
    lastAllocatedAt: daysAgo(18),
    createdAt: daysAgo(42),
    pausedAt: daysAgo(5),
  },
];

const campaigns = {};
for (const seed of campaignSeed) {
  const campaign = await GrowthCampaignModel.create({
    ownerId: ada._id,
    name: seed.name,
    category: seed.category,
    brief: seed.brief,
    status: seed.status,
    budget: seed.budget,
    flight: seed.flight,
    capacity: seed.capacity,
    targetAudience: seed.targetAudience,
    supportQuality: seed.supportQuality,
    trackingCode: seed.trackingCode,
    fundingReference: seed.fundingReference,
    activatedAt: seed.activatedAt,
    activatedBy: ada._id,
    pausedAt: seed.pausedAt,
    lastAllocatedAt: seed.lastAllocatedAt,
  });
  await GrowthCampaignModel.updateOne(
    { _id: campaign._id },
    { $set: { createdAt: seed.createdAt, updatedAt: seed.createdAt } },
    { timestamps: false },
  );
  campaigns[seed.key] = campaign;
  console.log(`campaign ${seed.key}: ${seed.name} · ${seed.status}`);
}

const password = await bcrypt.hash('DemoCampaign!2345', 10);
const signupSeed = [
  // Lagos campaign — 8 signups, 4 activated, 3 retained after 7 days.
  { key: 'kemi', name: 'Kemi', surname: 'Balogun', email: 'demo.campaign.kemi@marketspase.test', phone: '08039990101', state: 'Lagos', city: 'Lekki', accountState: 'partner', createdAt: daysAgo(15), activatedAt: daysAgo(13), lastSeenAt: daysAgo(2), campaign: 'lagos', allocated: true },
  { key: 'ifeanyi', name: 'Ifeanyi', surname: 'Okafor', email: 'demo.campaign.ifeanyi@marketspase.test', phone: '08039990102', state: 'Lagos', city: 'Ikeja', accountState: 'partner', createdAt: daysAgo(14), activatedAt: daysAgo(12), lastSeenAt: daysAgo(1), campaign: 'lagos', allocated: true },
  { key: 'zainab', name: 'Zainab', surname: 'Yusuf', email: 'demo.campaign.zainab@marketspase.test', phone: '08039990103', state: 'Ogun', city: 'Abeokuta', accountState: 'partner', createdAt: daysAgo(12), activatedAt: daysAgo(10), lastSeenAt: daysAgo(3), campaign: 'lagos', allocated: true },
  { key: 'bola', name: 'Bola', surname: 'Adeyemi', email: 'demo.campaign.bola@marketspase.test', phone: '08039990104', state: 'Lagos', city: 'Yaba', accountState: 'partner', createdAt: daysAgo(11), activatedAt: daysAgo(9), lastSeenAt: daysAgo(8), campaign: 'lagos', allocated: false },
  { key: 'amaka', name: 'Amaka', surname: 'Eze', email: 'demo.campaign.amaka@marketspase.test', phone: '08039990105', state: 'Lagos', city: 'Surulere', accountState: 'member', createdAt: daysAgo(8), activatedAt: null, lastSeenAt: daysAgo(1), campaign: 'lagos', allocated: false },
  { key: 'tobi', name: 'Tobi', surname: 'Ogunleye', email: 'demo.campaign.tobi@marketspase.test', phone: '08039990106', state: 'Ogun', city: 'Sagamu', accountState: 'member', createdAt: daysAgo(6), activatedAt: null, lastSeenAt: daysAgo(2), campaign: 'lagos', allocated: false },
  { key: 'halima', name: 'Halima', surname: 'Bello', email: 'demo.campaign.halima@marketspase.test', phone: '08039990107', state: 'Lagos', city: 'Maryland', accountState: 'member', createdAt: daysAgo(4), activatedAt: null, lastSeenAt: daysAgo(1), campaign: 'lagos', allocated: false },
  { key: 'chidi', name: 'Chidi', surname: 'Nnamdi', email: 'demo.campaign.chidi@marketspase.test', phone: '08039990108', state: 'Lagos', city: 'Gbagada', accountState: 'member', createdAt: daysAgo(2), activatedAt: null, lastSeenAt: new Date(), campaign: 'lagos', allocated: false },
  // South-west campaign — 4 signups, 1 activated and retained.
  { key: 'seyi', name: 'Seyi', surname: 'Akinola', email: 'demo.campaign.seyi@marketspase.test', phone: '08039990109', state: 'Oyo', city: 'Ibadan', accountState: 'partner', createdAt: daysAgo(24), activatedAt: daysAgo(20), lastSeenAt: daysAgo(9), campaign: 'southwest', allocated: true },
  { key: 'funmi', name: 'Funmi', surname: 'Ojo', email: 'demo.campaign.funmi@marketspase.test', phone: '08039990110', state: 'Osun', city: 'Osogbo', accountState: 'member', createdAt: daysAgo(19), activatedAt: null, lastSeenAt: daysAgo(7), campaign: 'southwest', allocated: false },
  { key: 'dapo', name: 'Dapo', surname: 'Lawal', email: 'demo.campaign.dapo@marketspase.test', phone: '08039990111', state: 'Lagos', city: 'Agege', accountState: 'member', createdAt: daysAgo(14), activatedAt: null, lastSeenAt: daysAgo(2), campaign: 'southwest', allocated: false },
  { key: 'grace', name: 'Grace', surname: 'Umeh', email: 'demo.campaign.grace@marketspase.test', phone: '08039990112', state: 'Oyo', city: 'Ogbomoso', accountState: 'member', createdAt: daysAgo(9), activatedAt: null, lastSeenAt: daysAgo(1), campaign: 'southwest', allocated: false },
];

const signups = {};
for (const row of signupSeed) {
  const campaign = campaigns[row.campaign];
  const activated = row.accountState === 'partner';
  const partner = await PartnersModel.create({
    username: `demo_${row.key}`,
    name: row.name,
    surname: row.surname,
    email: row.email,
    phone: row.phone,
    password,
    role: 'User',
    status: true,
    emailVerified: true,
    emailVerifiedAt: row.createdAt,
    tnc: true,
    accountState: row.accountState,
    kycStatus: activated ? 'verified' : 'pending',
    kycSubmittedAt: row.createdAt,
    kycVerifiedAt: activated ? row.activatedAt : null,
    activatedAt: row.activatedAt,
    ...(activated ? { activationTier: 'essential' } : {}),
    commissionRank: 'Partner',
    commissionRankSource: 'admin',
    commissionRankReason: 'Campaign demo',
    campaignCode: campaign.trackingCode,
    partnerOf: row.allocated ? ada._id : null,
    systemOwned: !row.allocated,
    placementCampaignId: row.allocated ? campaign._id : null,
    placedAt: row.allocated ? row.activatedAt : null,
    balance: activated ? 12500 : 0,
    bonusBalance: 0,
    address: {
      street: '12 Demo Close',
      city: row.city,
      state: row.state,
      country: 'Nigeria',
    },
    bio: '',
    lastSeenAt: row.lastSeenAt,
    lastLoginAt: row.lastSeenAt,
    createdAt: row.createdAt,
  });
  await PartnersModel.collection.updateOne(
    { _id: partner._id },
    {
      $set: timestamp(row.createdAt),
      ...(activated ? {} : { $unset: { activationTier: '' } }),
    },
  );
  signups[row.key] = { ...partner.toObject(), seed: row };
}

const allocationRows = [
  { key: 'kemi', score: { fairness: 88, contribution: 72, fit: 95, capacitySupport: 82, total: 84 }, reason: 'Preferred state matched. Seven-day retention is strong.' },
  { key: 'ifeanyi', score: { fairness: 81, contribution: 68, fit: 92, capacitySupport: 82, total: 80 }, reason: 'Preferred state matched. Active after activation.' },
  { key: 'zainab', score: { fairness: 76, contribution: 64, fit: 84, capacitySupport: 78, total: 75 }, reason: 'Fallback state used after preferred-state capacity tightened.' },
  { key: 'seyi', score: { fairness: 84, contribution: 60, fit: 90, capacitySupport: 72, total: 78 }, reason: 'Preferred state matched. Low weekly cap respected.' },
];

for (const row of allocationRows) {
  const signup = signups[row.key];
  const campaign = campaigns[signup.seed.campaign];
  const queue = await ActivationQueueEntryModel.create({
    partnerId: signup._id,
    status: 'allocated',
    tier: 'essential',
    enteredAt: new Date(signup.seed.activatedAt.getTime() - day),
    allocatedAt: signup.seed.activatedAt,
    campaignId: campaign._id,
  });
  await PartnerAllocationModel.create({
    partnerId: signup._id,
    ownerId: ada._id,
    campaignId: campaign._id,
    queueEntryId: queue._id,
    status: 'active',
    score: row.score,
    components: {
      waitDays: 1,
      budgetTotal: campaign.budget.total,
      supportQuality: campaign.supportQuality,
      capacityRemaining: campaign.capacity.total - campaign.capacity.allocated,
      partnerState: signup.seed.state,
    },
    explanation: [row.reason, 'Placed by fair allocation from the campaign queue.'],
    allocatedAt: signup.seed.activatedAt,
  });
}

const summary = {
  database: mongoose.connection.name,
  owner: { email: 'ada@marketspase.test', name: 'Ada Obi', balance: 188600 },
  campaigns: campaignSeed.map((row) => ({
    name: row.name,
    status: row.status,
    budget: row.budget.total,
    spent: row.budget.spent,
    slots: `${row.capacity.allocated}/${row.capacity.total}`,
    trackingCode: row.trackingCode,
  })),
  signups: signupSeed.length,
  activated: signupSeed.filter((row) => row.accountState === 'partner').length,
  placements: allocationRows.length,
};
console.log(JSON.stringify(summary, null, 2));

await mongoose.connection.close(false);
