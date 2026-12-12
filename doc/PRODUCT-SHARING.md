# Product sharing and social preview

MarketSpase resellers can share an approved product from their own storefront
without changing the cart, checkout or order model.

## Public endpoints

| Endpoint | Purpose |
| --- | --- |
| `GET /v1/stores/:slug/products/:productId/share` | Returns share metadata, caption, product URL and preview URL |
| `GET /share/store/:slug/product/:productId` | Returns crawlable Open Graph HTML and redirects browsers to the storefront product page |

The share link is a preview URL so WhatsApp, Facebook and X receive the product
image, title and price. The customer is then redirected to the reseller product
page and checks out normally.

## Frontend behaviour

- The storefront product page has a **Share product** action.
- Mobile also shows a floating **Share** button.
- My Store listing rows have **Share** for published listings.
- The native share sheet is used when available. It can share a generated
  1080 × 1920 status image when the browser and image CORS allow it.
- If native sharing or the image cannot be prepared, the caption and reseller
  product link are copied instead.
- If clipboard access is unavailable, WhatsApp's text share URL is opened.

WhatsApp does not provide a web API for publishing directly to Status. The
native share sheet is the closest supported flow; the reseller selects
WhatsApp → Status. Do not promise fully automatic status publishing.

## Configuration

```text
STORE_PUBLIC_URL=https://store.marketspase.com
SHARE_PUBLIC_BASE_URL=https://api.marketspase.com
```

`SHARE_PUBLIC_BASE_URL` is optional. When empty, the API request origin is used
for social-preview links. Set it explicitly in production when the API is
behind a proxy or custom domain.

## Safety

- Sharer links always point at the reseller's storefront, never the generic
  catalogue, so margin and checkout attribution stay correct.
- Existing checkout, stock, escrow and order behaviour is unchanged.
- Missing products return a safe 404 share page.
- All share HTML is escaped.
- If image/card generation fails, link sharing still works.
