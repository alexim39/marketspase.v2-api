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
const daysAhead = (n) => new Date(Date.now() + n * day);

await mongoose.connect(uri);
console.log(`[seed-demo-pipeline] ${mongoose.connection.name}`);

const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' });
if (!ada) {
  console.error('ada@marketspase.test not found — run seed-demo-scene first.');
  process.exit(2);
}

await ProspectModel.deleteMany({ partnerId: ada._id });

const seed = [
  {
    name: 'Tolu', surname: 'Adebayo', phone: '08034567890', source: 'Referral', relationship: 'Referral',
    stage: 'Interested', priority: 'high', days: 2,
    note: 'Wants the product page and a follow-up on Thursday. Interested in the bundle.',
    comm: { type: 'whatsapp', interest: 'hot', outcome: 'Follow-up set', followUpDate: daysAhead(2), action: 'Send the product page', description: 'Wanted pricing for the wellness bundle and asked for a short follow-up.' },
  },
  {
    name: 'Ngozi', surname: 'Eze', phone: '08034567891', source: 'Instagram', relationship: 'Other',
    stage: 'Contacted', priority: 'normal', days: 5,
    note: 'Asked about the wellness bundle. Follow up with the guide.',
    comm: { type: 'whatsapp', interest: 'warm', outcome: 'Follow-up set', followUpDate: daysAgo(1), action: 'Call after work', description: 'Sent the product overview. She asked for time to compare the bundle.' },
  },
  {
    name: 'Emeka', surname: 'Obi', phone: '08034567892', source: 'Personal conversation', relationship: 'Friend',
    stage: 'New', priority: 'normal', days: 1,
    note: 'New lead from a WhatsApp conversation.',
    comm: { type: 'whatsapp', interest: 'cold', outcome: 'No answer', followUpDate: daysAhead(4), action: 'Try a WhatsApp voice note', description: 'First message sent. No reply yet.' },
  },
  {
    name: 'Aisha', surname: 'Bello', phone: '08034567893', source: 'Church', relationship: 'Church',
    stage: 'In Negotiation', priority: 'high', days: 4,
    note: 'Comparing the bundle with the single bottle. Booked a Saturday presentation.',
    comm: { type: 'whatsapp', interest: 'hot', outcome: 'Booked session', followUpDate: daysAhead(1), action: 'Confirm Saturday presentation', description: 'Walked through the bundle. She booked a presentation for Saturday.' },
  },
  {
    name: 'Femi', surname: 'Ogun', phone: '08034567894', source: 'Referral', relationship: 'Referral',
    stage: 'Converted', priority: 'normal', days: 8,
    note: 'Signed up after the showcase. Share the signup link and help him activate.',
    comm: { type: 'whatsapp', interest: 'warm', outcome: 'Booked session', action: 'Welcome and onboard', description: 'Signed up after the showcase. Send the activation steps.' },
  },
  {
    name: 'Grace', surname: 'Musa', phone: '08034567895', source: 'Neighbour', relationship: 'Neighbour',
    stage: 'Contacted', priority: 'normal', days: 9,
    note: 'Asked for a call next week. No answer on the last two attempts.',
    comm: { type: 'whatsapp', interest: 'warm', outcome: 'No answer', followUpDate: daysAgo(3), action: 'Try again in the evening', description: 'No answer. Sent a short follow-up message.' },
  },
  {
    name: 'Yemi', surname: 'Alade', phone: '08034567896', source: 'Event', relationship: 'Other',
    stage: 'Closed', priority: 'normal', days: 12,
    note: 'Not ready to start right now. Revisit next quarter.',
    comm: { type: 'call', interest: 'cold', outcome: 'Closed-lost', action: 'Revisit next quarter', description: 'Not ready to start. Happy to be contacted next quarter.' },
  },
];

const created = [];
for (const row of seed) {
  const terminal = row.stage === 'Converted' || row.stage === 'Closed';
  const doc = await ProspectModel.create({
    prospectName: row.name,
    prospectSurname: row.surname,
    prospectPhone: row.phone,
    prospectEmail: `${row.name.toLowerCase()}.${row.surname.toLowerCase()}@example.com`,
    prospectSource: row.source,
    relationship: row.relationship,
    priority: row.priority,
    consentToContact: true,
    notes: row.note,
    partnerId: ada._id,
    deletedAt: null,
    status: {
      name: row.stage === 'New' ? 'New Prospect' : row.stage,
      stage: row.stage,
      status: terminal ? 'Closed' : 'Open',
      stageEnteredAt: daysAgo(row.days),
      expectedDecisionDate: row.stage === 'In Negotiation' ? daysAhead(3) : undefined,
    },
    stageHistory: [{ from: 'New', to: row.stage, at: daysAgo(row.days), by: String(ada._id), byName: 'Ada Obi' }],
    communications: [{
      date: daysAgo(row.days),
      type: row.comm.type,
      duration: row.comm.type === 'call' ? 8 : 0,
      description: row.comm.description,
      followUpAction: row.comm.action,
      followUpDate: row.comm.followUpDate,
      outcome: row.comm.outcome,
      topicsDiscussed: ['Product', 'Business'],
      interestLevel: row.comm.interest,
      createdBy: String(ada._id),
      createdByName: 'Ada Obi',
      status: terminal ? 'Closed' : 'Open',
    }],
  });
  created.push({ id: String(doc._id), name: `${row.name} ${row.surname}`, stage: row.stage, priority: row.priority });
}

console.log(JSON.stringify({
  database: mongoose.connection.name,
  owner: 'ada@marketspase.test',
  prospects: created,
}, null, 2));

await mongoose.connection.close(false);
