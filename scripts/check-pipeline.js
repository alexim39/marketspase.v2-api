import 'dotenv/config';
import mongoose from 'mongoose';
import { ProspectModel } from '../src/apps/prospect/models/prospect.model.js';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';

await mongoose.connect(process.env.MONGODB_URI || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME)}:${encodeURIComponent(process.env.MONGODB_PASSWORD)}@${process.env.MONGODB_HOST || 'cluster0.ab5nviz.mongodb.net'}/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`);
const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' }).lean();
const rows = await ProspectModel.find({ partnerId: ada._id }).lean();
console.log(JSON.stringify(rows.map((r) => ({
  id: String(r._id),
  name: `${r.prospectName} ${r.prospectSurname ?? ''}`.trim(),
  stage: r.status?.stage,
  status: r.status?.status,
  stageEnteredAt: r.status?.stageEnteredAt,
  comms: (r.communications ?? []).map((c) => ({ type: c.type, date: c.date, followUpDate: c.followUpDate, action: c.followUpAction, outcome: c.outcome })),
})), null, 2));
await mongoose.connection.close(false);
