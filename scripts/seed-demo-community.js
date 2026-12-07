import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { EventModel, EventRsvpModel, EventCommentModel } from '../src/modules/events/infrastructure/Events.mongo.repository.js';
import { MessageModel } from '../src/modules/messaging/infrastructure/Messaging.mongo.repository.js';

const dbName = process.env.MONGODB_DATABASE || 'marketspaseV2_e2e_demo';
const uri = process.env.MONGODB_URI
  || `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.ab5nviz.mongodb.net/${dbName}?retryWrites=true&w=majority`;

const DAY = 24 * 60 * 60 * 1000;
const at = (days, hour = 10) => {
  const d = new Date(Date.now() + days * DAY);
  d.setHours(hour, 0, 0, 0);
  return d;
};

const emails = [
  'tunde.bello@marketspase.test',
  'fola.yusuf@marketspase.test',
  'chinedu.nwosu@marketspase.test',
];

await mongoose.connect(uri, { serverSelectionTimeoutMS: 20000 });
try {
  const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' }).lean();
  if (!ada) throw new Error('Ada demo partner not found');
  const downline = await PartnersModel.find({ email: { $in: emails } }).lean();
  const byEmail = Object.fromEntries(downline.map((p) => [p.email, p]));
  const tunde = byEmail['tunde.bello@marketspase.test'];
  const fola = byEmail['fola.yusuf@marketspase.test'];
  const chinedu = byEmail['chinedu.nwosu@marketspase.test'];
  if (!tunde || !fola || !chinedu) throw new Error('Demo downline missing');

  const titles = ['Weekly team training: follow-up that converts', 'Saturday training in Ikeja'];
  const old = await EventModel.find({ authorId: ada._id, title: { $in: titles } }).select('_id').lean();
  const oldIds = old.map((e) => e._id);
  if (oldIds.length) {
    await EventRsvpModel.deleteMany({ eventId: { $in: oldIds } });
    await EventCommentModel.deleteMany({ eventId: { $in: oldIds } });
    await EventModel.deleteMany({ _id: { $in: oldIds } });
  }

  const upcomingStart = at(6, 10);
  const upcoming = await EventModel.create({
    authorId: ada._id,
    title: 'Weekly team training: follow-up that converts',
    body: 'Bring one live conversation and one question. We will practise the invitation, the follow-up and the next-step close. Join online or at the Lagos hub.',
    startsAt: upcomingStart,
    endsAt: new Date(upcomingStart.getTime() + 90 * 60 * 1000),
    location: 'Lagos hub, Ikeja · online link in discussion',
    scope: 'global',
    featured: true,
    featuredUntil: upcomingStart,
  });

  const pastStart = at(-1, 10);
  const past = await EventModel.create({
    authorId: ada._id,
    title: 'Saturday training in Ikeja',
    body: 'We reviewed the QSG invitation, handled price objections and practised the first 14 days. The recap and next actions are in the discussion.',
    startsAt: pastStart,
    endsAt: new Date(pastStart.getTime() + 90 * 60 * 1000),
    location: 'Lagos hub, Ikeja',
    scope: 'global',
    featured: false,
    featuredUntil: null,
  });

  await EventRsvpModel.insertMany([
    { eventId: upcoming._id, partnerId: ada._id, status: 'going', attended: null },
    { eventId: upcoming._id, partnerId: tunde._id, status: 'going', attended: null },
    { eventId: upcoming._id, partnerId: fola._id, status: 'going', attended: null },
    { eventId: upcoming._id, partnerId: chinedu._id, status: 'interested', attended: null },
    { eventId: past._id, partnerId: ada._id, status: 'going', attended: true },
    { eventId: past._id, partnerId: tunde._id, status: 'going', attended: true },
    { eventId: past._id, partnerId: fola._id, status: 'going', attended: false },
    { eventId: past._id, partnerId: chinedu._id, status: 'going', attended: true },
  ]);

  const minutesAgo = (m) => new Date(Date.now() - m * 60 * 1000);
  await EventCommentModel.insertMany([
    { eventId: upcoming._id, authorId: tunde._id, body: 'Can we cover what to say when someone asks for the price first?', createdAt: minutesAgo(180) },
    { eventId: upcoming._id, authorId: fola._id, body: 'I will bring one invitation example that worked this week.', createdAt: minutesAgo(140) },
    { eventId: upcoming._id, authorId: ada._id, body: 'Yes. Bring the conversation and we will practise the next step together.', createdAt: minutesAgo(100) },
    { eventId: past._id, authorId: tunde._id, body: 'The follow-up demo was useful. I used it on Monday and booked a call.', createdAt: minutesAgo(160) },
    { eventId: past._id, authorId: chinedu._id, body: 'Thanks for the recap. The three-action onboarding note helped.', createdAt: minutesAgo(120) },
  ], { timestamps: false });

  const partnerIds = [ada._id, ...downline.map((d) => d._id)];
  await MessageModel.deleteMany({
    $or: [
      { senderId: ada._id, recipientId: { $in: downline.map((d) => d._id) } },
      { senderId: { $in: downline.map((d) => d._id) }, recipientId: ada._id },
    ],
  });

  const messages = [
    { senderId: tunde._id, recipientId: ada._id, kind: 'direct', body: 'Good evening Ada. I sent three invitations today. One asked for the product page. What should I send?', readAt: new Date(Date.now() - 15 * 60 * 1000), createdAt: minutesAgo(40) },
    { senderId: ada._id, recipientId: tunde._id, kind: 'direct', body: 'Great work. Send the product page and ask one question about the problem they want to solve. Book a 15-minute call for tomorrow.', readAt: new Date(Date.now() - 20 * 60 * 1000), createdAt: minutesAgo(30) },
    { senderId: tunde._id, recipientId: ada._id, kind: 'direct', body: 'Done. The call is booked for 6pm tomorrow.', readAt: null, createdAt: minutesAgo(10) },
    { senderId: chinedu._id, recipientId: ada._id, kind: 'direct', body: 'I am on IPO lesson 3. Can we review the follow-up framework on Saturday?', readAt: null, createdAt: minutesAgo(25) },
    { senderId: fola._id, recipientId: ada._id, kind: 'direct', body: 'The Saturday training helped. I have two people interested in the bundle.', readAt: new Date(Date.now() - 30 * 60 * 1000), createdAt: minutesAgo(55) },
    { senderId: ada._id, recipientId: fola._id, kind: 'direct', body: 'Send them the bundle page and book a 15-minute call. Keep the next step simple.', readAt: new Date(Date.now() - 35 * 60 * 1000), createdAt: minutesAgo(28) },
  ];
  await MessageModel.insertMany(messages, { timestamps: false });

  console.log(`demo community seeded: events ${upcoming._id}, ${past._id}; messages ${messages.length}; partners ${partnerIds.length}`);
} finally {
  await mongoose.disconnect();
}
