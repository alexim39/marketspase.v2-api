import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { ProspectModel } from '../src/apps/prospect/models/prospect.model.js';
await mongoose.connect(process.env.MONGODB_URI || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME)}:${encodeURIComponent(process.env.MONGODB_PASSWORD)}@${process.env.MONGODB_HOST || 'cluster0.ab5nviz.mongodb.net'}/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`);
const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' }).lean();
const rows = await ProspectModel.find({ partnerId: ada._id, prospectPhone: /^08039991/ }).select('prospectName prospectSurname prospectPhone prospectEmail createdAt').lean();
console.log(rows);
await mongoose.connection.close(false);
