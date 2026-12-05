import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { CartModel } from '../src/modules/billing/infrastructure/Billing.models.js';
import { ProgressionModel } from '../src/modules/progression/infrastructure/Progression.mongo.repository.js';
import { GoalModel } from '../src/modules/goals/infrastructure/Goals.mongo.repository.js';
import { MentorHandoffModel } from '../src/modules/mentor-handoff/infrastructure/MentorHandoff.models.js';
import { MentorCheckinModel } from '../src/modules/crm/infrastructure/MentorCheckin.model.js';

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
const monthStart = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
const monthEnd = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0, 23, 59, 59);

await mongoose.connect(uri);
console.log(`[seed-demo-team] ${mongoose.connection.name}`);

const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' });
if (!ada) {
  console.error('ada@marketspase.test not found — run seed-demo-scene first.');
  process.exit(2);
}

const usernames = ['tundeb', 'folay', 'chinedun', 'demo_kemi', 'demo_ifeanyi', 'demo_zainab', 'demo_seyi', 'davida'];
const members = await PartnersModel.find({ username: { $in: usernames } });
const byName = new Map(members.map((m) => [m.username, m]));
for (const username of usernames) {
  if (!byName.has(username)) {
    console.error(`Missing demo team member @${username}. Run seed-demo-scene and seed-demo-campaigns first.`);
    process.exit(2);
  }
}

const profileSeed = [
  { username: 'tundeb', state: 'partner', days: 28, activated: 24, lastSeen: 1, tier: 'signature', rank: 'Partner' },
  { username: 'folay', state: 'partner', days: 26, activated: 22, lastSeen: 2, tier: 'signature', rank: 'Builder' },
  { username: 'chinedun', state: 'member', days: 20, activated: null, lastSeen: 10, tier: null, rank: 'Partner' },
  { username: 'demo_kemi', state: 'partner', days: 40, activated: 30, lastSeen: 1, tier: 'essential', rank: 'Partner' },
  { username: 'demo_ifeanyi', state: 'partner', days: 36, activated: 28, lastSeen: 1, tier: 'essential', rank: 'Partner' },
  { username: 'demo_zainab', state: 'partner', days: 33, activated: 27, lastSeen: 2, tier: 'essential', rank: 'Partner' },
  { username: 'demo_seyi', state: 'partner', days: 35, activated: 22, lastSeen: 5, tier: 'essential', rank: 'Partner' },
  { username: 'davida', state: 'member', days: 0, activated: null, lastSeen: 0, tier: null, rank: 'Partner' },
];

for (const row of profileSeed) {
  const member = byName.get(row.username);
  const update = {
    $set: {
      partnerOf: ada._id,
      systemOwned: false,
      accountState: row.state,
      kycStatus: 'verified',
      kycVerifiedAt: daysAgo(Math.max(row.days - 1, 0)),
      emailVerified: true,
      emailVerifiedAt: daysAgo(row.days),
      tnc: true,
      status: true,
      activatedAt: row.activated === null ? null : daysAgo(row.activated),
      activationTier: row.tier,
      commissionRank: row.rank,
      commissionRankSource: 'admin',
      commissionRankReason: 'Demo team',
      lastSeenAt: daysAgo(row.lastSeen),
      lastLoginAt: daysAgo(row.lastSeen),
      mentorContactPreference: row.username === 'davida' ? 'whatsapp' : 'in_app',
      mentorContactPreferenceUpdatedAt: daysAgo(row.lastSeen),
      mentorContactConsentAt: row.username === 'davida' ? daysAgo(0) : null,
      address: {
        street: '12 Demo Close',
        city: row.username === 'demo_zainab' ? 'Abeokuta' : 'Lagos',
        state: row.username === 'demo_zainab' ? 'Ogun' : 'Lagos',
        country: 'Nigeria',
      },
      bio: row.state === 'partner' ? 'Building a product-first business with support from my mentor.' : 'Preparing to activate.',
    },
    $unset: {
      deletedAt: '',
    },
  };
  if (row.username === 'davida') {
    update.$set.createdAt = daysAgo(0);
  }
  await PartnersModel.updateOne({ _id: member._id }, update, { timestamps: false });
  await PartnersModel.collection.updateOne(
    { _id: member._id },
    { $set: { createdAt: daysAgo(row.days), updatedAt: new Date() } },
  );
}

const team = usernames.map((u) => byName.get(u));
const byUser = (u) => byName.get(u);

const fullTraining = ['tundeb', 'folay', 'demo_kemi', 'demo_ifeanyi', 'demo_zainab'];
const ipoOnly = ['demo_seyi'];
const none = ['chinedun', 'davida'];
const stamp = (whenDays, confirmedDays) => ({
  done: true,
  at: daysAgo(whenDays),
  confirmedBy: ada._id,
  confirmedAt: daysAgo(confirmedDays),
});
const empty = { done: false, at: null, confirmedBy: null, confirmedAt: null };

for (const u of usernames) {
  const member = byUser(u);
  const isFull = fullTraining.includes(u);
  const isIpo = ipoOnly.includes(u);
  await ProgressionModel.findOneAndUpdate(
    { partnerId: member._id },
    {
      $set: {
        partnerId: member._id,
        level: u === 'folay' ? 'builder' : 'partner',
        levelAt: daysAgo(20),
        ipo: isFull ? stamp(22, 20) : isIpo ? stamp(18, 16) : empty,
        qsg: isFull ? stamp(16, 14) : empty,
        smo: isFull ? stamp(10, 8) : empty,
        leadership: empty,
        fullTime: empty,
        office: empty,
        onboardingSession: isFull ? stamp(25, 24) : empty,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
}

await CartModel.deleteMany({ partner: { $in: team.map((m) => m._id) } });
await CartModel.deleteMany({ partner: ada._id, orderNumber: /^TEAM-DEMO/ });

const cartSeed = [
  ['TEAM-DEMO-TUNDE', 'tundeb', 420000, 25],
  ['TEAM-DEMO-FOLA', 'folay', 380000, 21],
  ['TEAM-DEMO-KEMI', 'demo_kemi', 310000, 18],
  ['TEAM-DEMO-IFEANYI', 'demo_ifeanyi', 260000, 14],
  ['TEAM-DEMO-ZAINAB', 'demo_zainab', 250000, 10],
  ['TEAM-DEMO-SEYI', 'demo_seyi', 240000, 7],
];
for (const [orderNumber, username, totalCost, days] of cartSeed) {
  await CartModel.create({
    orderNumber,
    partner: byUser(username)._id,
    products: [],
    totalCost,
    saleMode: 'personal',
    commissionPlan: 'growth',
    orderStatus: 'Completed',
    createdAt: daysAgo(days),
  });
}

const priorSeed = [
  ['TEAM-DEMO-PREV-TUNDE', 'tundeb', 320000, 45],
  ['TEAM-DEMO-PREV-FOLA', 'folay', 300000, 42],
  ['TEAM-DEMO-PREV-KEMI', 'demo_kemi', 260000, 39],
  ['TEAM-DEMO-PREV-IFEANYI', 'demo_ifeanyi', 240000, 36],
];
for (const [orderNumber, username, totalCost, days] of priorSeed) {
  await CartModel.create({
    orderNumber,
    partner: byUser(username)._id,
    products: [],
    totalCost,
    saleMode: 'personal',
    commissionPlan: 'growth',
    orderStatus: 'Completed',
    createdAt: daysAgo(days),
  });
}

await CartModel.create([
  { orderNumber: 'TEAM-DEMO-ADA-1', partner: ada._id, products: [], totalCost: 280000, saleMode: 'personal', commissionPlan: 'growth', orderStatus: 'Completed', createdAt: daysAgo(12) },
  { orderNumber: 'TEAM-DEMO-ADA-2', partner: ada._id, products: [], totalCost: 170000, saleMode: 'personal', commissionPlan: 'growth', orderStatus: 'Completed', createdAt: daysAgo(5) },
]);

await GoalModel.deleteMany({ partnerId: ada._id });
await GoalModel.create([
  { partnerId: ada._id, title: 'Grow team volume to ₦1.5M', kind: 'team_volume', target: 1500000, startDate: daysAgo(30), endDate: daysAhead(30), status: 'active' },
  { partnerId: ada._id, title: 'Keep 5 teammates active', kind: 'active_team', target: 5, startDate: daysAgo(30), endDate: daysAhead(30), status: 'active' },
  { partnerId: ada._id, title: 'Welcome 4 new teammates', kind: 'team_recruitment', target: 4, startDate: daysAgo(30), endDate: daysAhead(30), status: 'active' },
]);

await MentorCheckinModel.deleteMany({ mentorId: ada._id, memberId: { $in: team.map((m) => m._id) } });
const checkinSeed = [
  ['tundeb', 'welcome', 28], ['tundeb', 'day3', 25], ['tundeb', 'day7', 21],
  ['folay', 'welcome', 24], ['folay', 'day3', 21],
  ['demo_kemi', 'welcome', 27], ['demo_kemi', 'day7', 20],
  ['demo_ifeanyi', 'welcome', 25], ['demo_zainab', 'welcome', 22], ['demo_zainab', 'day3', 19],
];
for (const [username, kind, days] of checkinSeed) {
  await MentorCheckinModel.create({
    mentorId: ada._id,
    memberId: byUser(username)._id,
    kind,
    note: kind === 'welcome' ? 'Sent a warm welcome and pointed to the first step.' : 'Checked progress and answered questions.',
    createdAt: daysAgo(days),
  });
}

const david = byUser('davida');
const chinedu = byUser('chinedun');

await MentorHandoffModel.deleteMany({
  partnerId: { $in: [david._id, chinedu._id] },
});

await MentorHandoffModel.create([
  {
    partnerId: david._id,
    mentorId: ada._id,
    source: 'referral',
    status: 'pending',
    preference: 'whatsapp',
    consentAt: daysAgo(0),
    joinedAt: daysAgo(0),
    note: '',
  },
  {
    partnerId: chinedu._id,
    mentorId: ada._id,
    source: 'referral',
    status: 'pending',
    preference: 'in_app',
    consentAt: null,
    joinedAt: daysAgo(20),
    note: 'Welcome is overdue. Check in before the next training step.',
  },
]);

console.log(JSON.stringify({
  database: mongoose.connection.name,
  owner: 'ada@marketspase.test',
  team: profileSeed.map((p) => ({
    username: p.username,
    state: p.state,
    activeOrder: cartSeed.some(([, username]) => username === p.username),
  })),
  metrics: {
    members: 8,
    activeOrders: 6,
    currentTeamVolume: 1860000,
    previousTeamVolume: 1120000,
    trainingFull: 5,
    trainingIpoOnly: 1,
    trainingNone: 2,
    checkins: checkinSeed.length,
    goals: 3,
    handoff: 'David Adeleke · pending · WhatsApp',
  },
}, null, 2));

await mongoose.connection.close(false);
