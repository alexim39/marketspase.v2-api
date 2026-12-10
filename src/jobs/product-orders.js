import { releaseDueProductEscrows } from '../apps/product/controllers/product.controller.js';

/** Release partner-product supplier payouts after the buyer-protection window. */
export const runProductEscrowReleaseJob = async (deps = {}) => {
  const release = deps.release ?? releaseDueProductEscrows;
  const started = Date.now();
  try {
    const result = await release();
    console.log(
      `[jobs] product-escrow-release: ${result.released}/${result.checked} released, ${result.failed} failed in ${Date.now() - started}ms`,
    );
    return result;
  } catch (error) {
    console.error('[jobs] product-escrow-release crashed:', error?.message ?? error);
    return { checked: 0, released: 0, failed: 1, commissionsReleased: 0 };
  }
};
