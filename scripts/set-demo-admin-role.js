import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';

const database = process.env.MONGODB_DATABASE;
const uri = process.env.MONGODB_URI
  || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME ?? '')}:${encodeURIComponent(process.env.MONGODB_PASSWORD ?? '')}@${process.env.MONGODB_HOST ?? 'cluster0.ab5nviz.mongodb.net'}/${database}?retryWrites=true&w=majority`;
await mongoose.connect(uri);
await PartnersModel.updateOne({ email: 'qa.admin@marketspase.test' }, { $set: { role: 'admin' } });
console.log('admin role set');
await mongoose.connection.close(false);
