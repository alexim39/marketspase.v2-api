import 'dotenv/config';
import mongoose from 'mongoose';
import { STARTER_PRODUCTS } from '../src/modules/onboarding/domain/StarterProduct.js';
import { StarterProductModel } from '../src/modules/onboarding/infrastructure/Onboarding.models.js';

const database = String(process.env.MONGODB_DATABASE ?? '').trim();
if (!/e2e|test|demo/i.test(database)) {
  console.error(`Refusing to seed "${database}" — database name must contain e2e, test or demo.`);
  process.exit(2);
}

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME ?? '')}:${encodeURIComponent(process.env.MONGODB_PASSWORD ?? '')}@${process.env.MONGODB_HOST ?? 'cluster0.ab5nviz.mongodb.net'}/${database}?retryWrites=true&w=majority`;

await mongoose.connect(uri);
for (const plan of STARTER_PRODUCTS) {
  await StarterProductModel.findOneAndUpdate(
    { sku: plan.sku },
    {
      $set: {
        sku: plan.sku,
        tier: plan.tier,
        name: plan.name,
        description: plan.description,
        price: plan.price,
        currency: plan.currency || 'NGN',
        images: (plan.images ?? []).map((image, index) => ({
          url: image.url,
          alt: image.alt || plan.name,
          order: image.order ?? index,
        })),
        active: plan.active !== false,
        sortOrder: plan.sortOrder ?? 0,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  );
  console.log(`seeded ${plan.tier}: ${plan.name} · ₦${plan.price}`);
}
console.log(`[seed-demo-starter-products] ${mongoose.connection.name}`);
await mongoose.connection.close(false);
