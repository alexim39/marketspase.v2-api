import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProductSharePayload,
  renderProductShareHtml,
  renderShareNotFoundHtml,
} from './StoreShare.js';

const store = { slug: 'ada', name: 'Ada Store' };
const product = {
  id: '507f1f77bcf86cd799439011',
  name: 'Custom Cap',
  retailPrice: 15000,
  shortDesc: 'A washed cotton cap.',
  media: [{ type: 'image', url: '/img/products/cap.svg' }],
};

test('product share payload uses the reseller preview link and store price', () => {
  const previous = process.env.STORE_PUBLIC_URL;
  process.env.STORE_PUBLIC_URL = 'https://store.example.test';
  try {
    const share = buildProductSharePayload({
      store,
      product,
      shareBaseUrl: 'https://api.example.test',
    });
    assert.equal(share.productUrl, 'https://store.example.test/ada/product/507f1f77bcf86cd799439011');
    assert.equal(share.shareUrl, 'https://api.example.test/share/store/ada/product/507f1f77bcf86cd799439011');
    assert.equal(share.priceLabel, '\u20a615,000');
    assert.match(share.caption, /Custom Cap/);
    assert.match(share.caption, /Ada Store/);
    assert.match(share.caption, /api\.example\.test\/share\/store\/ada/);
    assert.equal(share.image, 'https://store.example.test/img/products/cap.svg');
  } finally {
    if (previous === undefined) delete process.env.STORE_PUBLIC_URL;
    else process.env.STORE_PUBLIC_URL = previous;
  }
});

test('share preview HTML contains social metadata and redirects to the product', () => {
  const share = buildProductSharePayload({ store, product, shareBaseUrl: 'https://api.example.test' });
  const html = renderProductShareHtml({ share });
  assert.match(html, /property="og:title"/);
  assert.match(html, /property="og:image"/);
  assert.match(html, /property="product:price:amount" content="15000"/);
  assert.match(html, /http-equiv="refresh"/);
  assert.match(html, /location\.replace/);
});

test('share copy is escaped in HTML', () => {
  const share = buildProductSharePayload({
    store: { slug: 'ada', name: 'Ada <Store>' },
    product: { ...product, name: 'Cap <script>alert(1)<\/script>' },
    shareBaseUrl: 'https://api.example.test',
  });
  const html = renderProductShareHtml({ share });
  assert.doesNotMatch(html, /<script>alert\(1\)<\/script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /Ada &lt;Store&gt;/);
});

test('share not-found HTML is safe and noindexed', () => {
  const html = renderShareNotFoundHtml();
  assert.match(html, /Product not found/);
  assert.match(html, /noindex/);
});
