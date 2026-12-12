import { storePublicUrl } from './StoreOrderAccess.js';

const normalizeBase = (value) => String(value ?? '').trim().replace(/\/+$/, '');

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

const absoluteAsset = (value) => {
  const url = String(value ?? '').trim();
  if (!url) return '';
  if (/^https?:\/\//i.test(url)) return url;
  return `${storePublicUrl()}${url.startsWith('/') ? '' : '/'}${url}`;
};

const firstImage = (product = {}) => {
  const media = Array.isArray(product.media) ? product.media : [];
  const image = media.find((item) => item?.type !== 'video' && item?.url);
  return image?.url || product.image || product.images?.[0] || '';
};

export const productStoreUrl = (storeSlug, productId) => (
  `${storePublicUrl()}/${encodeURIComponent(String(storeSlug ?? ''))}/product/${encodeURIComponent(String(productId ?? ''))}`
);

export const productSharePreviewUrl = (storeSlug, productId, shareBaseUrl) => (
  `${normalizeBase(shareBaseUrl)}/share/store/${encodeURIComponent(String(storeSlug ?? ''))}/product/${encodeURIComponent(String(productId ?? ''))}`
);

export const buildProductSharePayload = ({ store = {}, product = {}, shareBaseUrl = '' } = {}) => {
  const name = String(product.name ?? 'MarketSpase product').trim();
  const storeName = String(store.name ?? store.slug ?? 'MarketSpase Store').trim();
  const price = Math.max(Number(product.retailPrice) || 0, 0);
  const currency = 'NGN';
  const productUrl = productStoreUrl(store.slug, product.id);
  const shareUrl = productSharePreviewUrl(store.slug, product.id, shareBaseUrl);
  const image = absoluteAsset(firstImage(product));
  const description = String(product.shortDesc || product.description || `Buy ${name} from ${storeName} on MarketSpase Store.`)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 280);
  const priceLabel = `\u20a6${price.toLocaleString('en-NG')}`;
  const caption = [
    name,
    priceLabel,
    description,
    `Shop from ${storeName}: ${shareUrl}`,
  ].filter(Boolean).join('\n');
  return {
    title: `${name} | ${storeName}`,
    description,
    caption,
    price,
    priceLabel,
    currency,
    image,
    storeName,
    storeSlug: store.slug,
    productId: product.id,
    productUrl,
    shareUrl,
  };
};

export const renderProductShareHtml = ({ share }) => {
  const title = escapeHtml(share.title);
  const description = escapeHtml(share.description);
  const image = escapeHtml(share.image);
  const productUrl = escapeHtml(share.productUrl);
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>${title}</title>
  <meta name="description" content="${description}">
  <meta name="robots" content="noindex,follow">
  <link rel="canonical" href="${productUrl}">
  <meta property="og:type" content="product">
  <meta property="og:site_name" content="MarketSpase Store">
  <meta property="og:title" content="${title}">
  <meta property="og:description" content="${description}">
  <meta property="og:url" content="${escapeHtml(share.shareUrl)}">
  ${image ? `<meta property="og:image" content="${image}">
  <meta property="og:image:secure_url" content="${image}">
  <meta property="og:image:alt" content="${title}">` : ''}
  <meta property="product:price:amount" content="${escapeHtml(share.price)}">
  <meta property="product:price:currency" content="${escapeHtml(share.currency)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${title}">
  <meta name="twitter:description" content="${description}">
  ${image ? `<meta name="twitter:image" content="${image}">` : ''}
  <meta http-equiv="refresh" content="0;url=${productUrl}">
  <style>
    body{font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;display:grid;min-height:100vh;place-items:center;margin:0;padding:24px}
    main{max-width:420px;text-align:center}
    img{max-width:100%;max-height:45vh;border-radius:16px;margin-bottom:20px}
    h1{font-size:1.35rem;margin:0 0 8px}
    p{color:#cbd5e1;line-height:1.5}
    a{display:inline-block;margin-top:12px;background:#22c55e;color:#052e16;padding:12px 20px;border-radius:999px;font-weight:700;text-decoration:none}
  </style>
</head>
<body>
  <main>
    ${image ? `<img src="${image}" alt="${title}">` : ''}
    <h1>${title}</h1>
    <p>${description}</p>
    <a href="${productUrl}">Open product</a>
  </main>
  <script>setTimeout(function(){location.replace(${JSON.stringify(share.productUrl)});},120);</script>
</body>
</html>`;
};

export const renderShareNotFoundHtml = () => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><title>Product not found</title></head>
<body style="font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;display:grid;min-height:100vh;place-items:center;margin:0">
<main style="text-align:center"><h1>Product not found</h1><p>This shared product is no longer available.</p></main>
</body></html>`;

export default buildProductSharePayload;
