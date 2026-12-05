import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { ProspectModel } from '../src/apps/prospect/models/prospect.model.js';

await mongoose.connect(process.env.MONGODB_URI || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME)}:${encodeURIComponent(process.env.MONGODB_PASSWORD)}@${process.env.MONGODB_HOST || 'cluster0.ab5nviz.mongodb.net'}/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`);
const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' }).lean();
const rows = await ProspectModel.find({ partnerId: ada._id }).select('partnerId createdAt status.stage').lean();
console.log(rows.map((r) => ({ partnerId: String(r.partnerId), createdAt: r.createdAt, stage: r.status?.stage })));
const start = new Date(Date.now() - 30 * 86400000);
const end = new Date();
console.log('string', await ProspectModel.aggregate([{ $match: { partnerId: String(ada._id), deletedAt: null, createdAt: { $gte: start, $lte: end } } }, { $group: { _id: '$status.stage', count: { $sum: 1 } } }]));
console.log('oid', await ProspectModel.aggregate([{ $match: { partnerId: ada._id, deletedAt: null, createdAt: { $gte: start, $lte: end } } }, { $group: { _id: '$status.stage', count: { $sum: 1 } } }]));
await mongoose.connection.close(false);
