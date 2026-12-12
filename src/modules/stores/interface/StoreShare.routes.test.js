import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { buildStoreShareRouter } from './StoreShare.routes.js';

const productId = '507f1f77bcf86cd799439011';

const makeApp = (repo) => {
  const app = express();
  app.use('/share', buildStoreShareRouter({ repo }));
  app.use((err, _req, res, _next) => {
    res.status(err?.statusCode ?? 500).json({ message: err?.message ?? 'error' });
  });
  return app;
};

const withServer = async (app, fn) => {
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  try {
    return await fn(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
};

test('share preview returns crawlable HTML and redirects browsers', async () => {
  const app = makeApp({
    getPublicProduct: async () => ({
      store: { slug: 'ada', name: 'Ada Store' },
      product: {
        id: productId,
        name: 'Custom Cap',
        retailPrice: 15000,
        shortDesc: 'A washed cotton cap.',
        media: [{ type: 'image', url: '/img/products/cap.svg' }],
      },
    }),
  });
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/share/store/ada/product/${productId}`);
    const body = await response.text();
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/);
    assert.match(body, /property="og:title"/);
    assert.match(body, /Custom Cap/);
    assert.match(body, /product\/507f1f77bcf86cd799439011/);
  });
});

test('unknown shared product returns a safe 404 page', async () => {
  const error = new Error('Product not found');
  error.statusCode = 404;
  const app = makeApp({ getPublicProduct: async () => { throw error; } });
  await withServer(app, async (base) => {
    const response = await fetch(`${base}/share/store/ada/product/${productId}`);
    const body = await response.text();
    assert.equal(response.status, 404);
    assert.match(body, /Product not found/);
  });
});
