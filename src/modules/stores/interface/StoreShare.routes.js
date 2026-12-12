import express from 'express';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { StoreRepository } from '../infrastructure/Store.mongo.repository.js';
import {
  buildProductSharePayload,
  renderProductShareHtml,
  renderShareNotFoundHtml,
} from '../domain/StoreShare.js';

/**
 * Public social-preview pages. Crawlers read the OG tags in the returned HTML;
 * browsers are redirected to the real storefront product page.
 */
export const buildStoreShareRouter = (deps = {}) => {
  const repo = deps.repo ?? new StoreRepository();
  const router = express.Router();

  const shareBaseUrl = (req) => (
    String(process.env.SHARE_PUBLIC_BASE_URL ?? '').trim()
    || `${req.protocol}://${req.get('host')}`
  );

  router.get('/store/:slug/product/:productId', asyncHandler(async (req, res) => {
    const slug = String(req.params.slug ?? '').trim();
    const productId = String(req.params.productId ?? '').trim();
    try {
      const data = await repo.getPublicProduct(slug, productId);
      const share = buildProductSharePayload({
        store: data.store,
        product: data.product,
        shareBaseUrl: shareBaseUrl(req),
      });
      res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=300');
      res.type('html').send(renderProductShareHtml({ share }));
    } catch (error) {
      if (error?.statusCode === 404) {
        res.status(404).type('html').send(renderShareNotFoundHtml());
        return;
      }
      throw error;
    }
  }));

  return router;
};

export default buildStoreShareRouter();
