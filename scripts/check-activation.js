import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { ActivationOrderModel, ActivationQueueEntryModel } from '../src/modules/onboarding/infrastructure/Onboarding.models.js';

await mongoose.connect(process.env.MONGODB_URI || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME)}:${encodeURIComponent(process.env.MONGODB_PASSWORD)}@${process.env.MONGODB_HOST || 'cluster0.ab5nviz.mongodb.net'}/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`);
const member = await PartnersModel.findOne({ email: 'qa.member@marketspase.test' }).lean();
console.log(JSON.stringify({
  name: `${member.name} ${member.surname}`,
  accountState: member.accountState,
  balance: member.balance,
  bonus: member.bonusBalance,
  activationTier: member.activationTier,
  activatedAt: member.activatedAt,
  orders: await ActivationOrderModel.find({ partnerId: member._id }).lean(),
  queue: await ActivationQueueEntryModel.find({ partnerId: member._id }).lean(),
}, null, 2));
await mongoose.connection.close(false);
