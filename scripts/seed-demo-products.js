import 'dotenv/config';
import mongoose from 'mongoose';
import { PartnersModel } from '../src/modules/identity-access/infrastructure/Auth.models.js';
import { CartModel, ProductModel } from '../src/modules/billing/infrastructure/Billing.models.js';

const database = String(process.env.MONGODB_DATABASE ?? '').trim();
if (!/e2e|test|demo/i.test(database)) {
  console.error(`Refusing to seed "${database}" — database name must contain e2e, test or demo.`);
  process.exit(2);
}

const uri = process.env.MONGODB_URI
  || `mongodb+srv://${encodeURIComponent(process.env.MONGODB_USERNAME ?? '')}:${encodeURIComponent(process.env.MONGODB_PASSWORD ?? '')}@${process.env.MONGODB_HOST ?? 'cluster0.ab5nviz.mongodb.net'}/${database}?retryWrites=true&w=majority`;

const day = 24 * 60 * 60 * 1000;
const daysAgo = (n) => new Date(Date.now() - n * day);

await mongoose.connect(uri);
console.log(`[seed-demo-products] ${mongoose.connection.name}`);

const ada = await PartnersModel.findOne({ email: 'ada@marketspase.test' });
if (!ada) {
  console.error('ada@marketspase.test not found — run seed-demo-scene first.');
  process.exit(2);
}

const product = await ProductModel.findOne({ sku: 'DEMO-H2OS-LUXE' });
if (!product) {
  console.error('DEMO-H2OS-LUXE not found — run seed-demo-scene first.');
  process.exit(2);
}

await CartModel.deleteMany({
  partner: ada._id,
  orderNumber: { $in: ['TEAM-DEMO-ADA-1', 'TEAM-DEMO-ADA-2', 'PROD-DEMO-ORDER-1001'] },
});

await CartModel.create({
  orderNumber: 'PROD-DEMO-ORDER-1001',
  partner: ada._id,
  products: [{
    product: product._id,
    quantity: 1,
    price: 450000,
    cogs: 260000,
    shippingCost: 0,
    commissionable: false,
    saleMode: 'personal',
    retailPrice: 450000,
    stockTracked: false,
  }],
  totalCost: 450000,
  saleMode: 'personal',
  grossMargin: 0,
  commissionableMargin: 0,
  commissionPlan: 'growth',
  orderStatus: 'Completed',
  createdAt: daysAgo(6),
  fulfilledAt: daysAgo(3),
});

console.log(JSON.stringify({
  database: mongoose.connection.name,
  owner: 'ada@marketspase.test',
  removed: ['TEAM-DEMO-ADA-1', 'TEAM-DEMO-ADA-2'],
  order: {
    number: 'PROD-DEMO-ORDER-1001',
    product: product.name,
    total: 450000,
    status: 'Completed',
  },
}, null, 2));

await mongoose.connection.close(false);
