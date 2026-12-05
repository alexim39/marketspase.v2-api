import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';

await mongoose.connect(process.env.MONGODB_URI || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME)}:${encodeURIComponent(process.env.MONGODB_PASSWORD)}@${process.env.MONGODB_HOST || 'cluster0.ab5nviz.mongodb.net'}/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`);
const rows = await PartnersModel.find({ email: { $in: ['tunde.bello@marketspase.test', 'fola.yusuf@marketspase.test', 'chinedu.nwosu@marketspase.test'] } })
  .select('name lastSeenAt lastLoginAt accountState partnerOf')
  .lean();
console.log(JSON.stringify(rows, null, 2));
await mongoose.connection.close(false);
