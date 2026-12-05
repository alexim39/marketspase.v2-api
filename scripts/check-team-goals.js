import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { GoalModel } from '../src/modules/goals/infrastructure/Goals.mongo.repository.js';

await mongoose.connect(process.env.MONGODB_URI || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME)}:${encodeURIComponent(process.env.MONGODB_PASSWORD)}@${process.env.MONGODB_HOST || 'cluster0.ab5nviz.mongodb.net'}/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`);
const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' }).lean();
const goals = await GoalModel.find({ partnerId: ada._id }).lean();
console.log(JSON.stringify(goals, null, 2));
await mongoose.connection.close(false);
