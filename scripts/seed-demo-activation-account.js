import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { ActivationOrderModel, ActivationQueueEntryModel } from '../src/modules/onboarding/infrastructure/Onboarding.models.js';

const database = String(process.env.MONGODB_DATABASE ?? '').trim();
if (!/e2e|test|demo/i.test(database)) {
  console.error(`Refusing to seed "${database}" — database name must contain e2e, test or demo.`);
  process.exit(2);
}

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME ?? '')}:${encodeURIComponent(process.env.MONGODB_PASSWORD ?? '')}@${process.env.MONGODB_HOST ?? 'cluster0.ab5nviz.mongodb.net'}/${database}?retryWrites=true&w=majority`;

await mongoose.connect(uri);

const member = await PartnersModel.findOne({ email: 'qa.member@marketspase.test' });
if (!member) {
  console.error('qa.member@marketspase.test not found — run seed-qa-accounts first.');
  process.exit(2);
}
const sponsor = await PartnersModel.findOne({ email: 'ada@marketspase.test' });

await PartnersModel.findByIdAndUpdate(member._id, {
  $set: {
    username: 'davida',
    name: 'David',
    surname: 'Adeleke',
    phone: '08039000003',
    profileImage: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&w=400&q=80',
    bio: '',
    address: { street: '', city: '', state: '', country: 'Nigeria' },
    accountState: 'member',
    kycStatus: 'verified',
    kycVerifiedAt: new Date(),
    emailVerified: true,
    emailVerifiedAt: new Date(),
    commissionRank: 'Partner',
    commissionRankSource: 'admin',
    commissionRankReason: 'Demo activation',
    balance: 60000,
    bonusBalance: 5000,
    partnerOf: sponsor?._id ?? null,
    systemOwned: false,
    mentorContactPreference: 'in_app',
    mentorContactPreferenceUpdatedAt: new Date(),
    lastSeenAt: new Date(),
    lastLoginAt: new Date(),
    tnc: true,
    status: true,
  },
  $unset: {
    activationOrderId: '',
    upgradeOrderId: '',
    upgradedAt: '',
    activatedAt: '',
    activationTier: '',
    storeSlug: '',
  },
});

await ActivationOrderModel.deleteMany({ partnerId: member._id });
await ActivationQueueEntryModel.deleteMany({ partnerId: member._id });

console.log(JSON.stringify({
  database: mongoose.connection.name,
  member: { id: String(member._id), email: 'qa.member@marketspase.test', username: 'davida', name: 'David Adeleke' },
  sponsor: sponsor ? { id: String(sponsor._id), name: 'Ada Obi' } : null,
  wallet: 60000,
  bonus: 5000,
  cash: 55000,
}, null, 2));

await mongoose.connection.close(false);
