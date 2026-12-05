import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { ProspectModel } from '../src/apps/prospect/models/prospect.model.js';

const database = String(process.env.MONGODB_DATABASE ?? '').trim();
if (!/e2e|test|demo/i.test(database)) {
  console.error(`Refusing to seed "${database}" — database name must contain e2e, test or demo.`);
  process.exit(2);
}

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME ?? '')}:${encodeURIComponent(process.env.MONGODB_PASSWORD ?? '')}@${process.env.MONGODB_HOST ?? 'cluster0.ab5nviz.mongodb.net'}/${database}?retryWrites=true&w=majority`;

const day = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * day);

await mongoose.connect(uri);
console.log(`[seed-demo-insights] ${mongoose.connection.name}`);

const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' });
if (!ada) {
  console.error('ada@marketspase.test not found — run seed-demo-scene first.');
  process.exit(2);
}

await ProspectModel.updateMany(
  {
    partnerId: ada._id,
    $or: [{ 'status.stage': null }, { 'status.stage': { $exists: false } }],
  },
  {
    $set: {
      'status.name': 'New Prospect',
      'status.stage': 'New',
      'status.status': 'Open',
      'status.stageEnteredAt': daysAgo(1),
    },
  },
);

await ProspectModel.updateMany(
  { partnerId: ada._id, prospectName: 'Bisi', prospectSurname: 'Okafor' },
  {
    $set: {
      'status.name': 'New Prospect',
      'status.stage': 'New',
      'status.status': 'Open',
      'status.stageEnteredAt': new Date(),
    },
  },
);

await ProspectModel.deleteMany({ partnerId: ada._id, prospectEmail: /^insight\.demo\./i });

const seed = [
  { name: 'Ifeoma', surname: 'Nwankwo', phone: '08039991001', days: 1 },
  { name: 'Kunle', surname: 'Ajayi', phone: '08039991002', days: 2 },
  { name: 'Amara', surname: 'Okonkwo', phone: '08039991003', days: 1 },
  { name: 'Segun', surname: 'Bakare', phone: '08039991004', days: 2 },
  { name: 'Halima', surname: 'Sani', phone: '08039991005', days: 1 },
  { name: 'Chidi', surname: 'Eze', phone: '08039991006', days: 2 },
];

const created = [];
for (const row of seed) {
  const doc = await ProspectModel.create({
    prospectName: row.name,
    prospectSurname: row.surname,
    prospectPhone: row.phone,
    prospectEmail: `insight.demo.${row.name.toLowerCase()}@marketspase.test`,
    prospectSource: 'Personal Page',
    relationship: 'Other',
    priority: 'normal',
    consentToContact: true,
    notes: 'New page enquiry. No outreach yet — review before first contact.',
    partnerId: ada._id,
    deletedAt: null,
    status: {
      name: 'New Prospect',
      stage: 'New',
      status: 'Open',
      stageEnteredAt: daysAgo(row.days),
    },
    stageHistory: [],
    communications: [],
  });
  await ProspectModel.collection.updateOne(
    { _id: doc._id },
    { $set: { createdAt: daysAgo(row.days), updatedAt: daysAgo(row.days) } },
  );
  created.push({ id: String(doc._id), name: `${row.name} ${row.surname}`, stage: 'New' });
}

console.log(JSON.stringify({
  database: mongoose.connection.name,
  owner: 'ada@marketspase.test',
  created,
  note: 'New-stage cohort for the recruitment funnel in Insights.',
}, null, 2));

await mongoose.connection.close(false);
