/**
 * Wallet-to-wallet transfer slice.
 *
 * Public member routes live under `/v1/wallet`; support reversals live under
 * `/v1/admin/wallet/transfers`. Money movement is transaction-strict and the
 * recipient credit always lands in the ordinary withdrawable balance.
 */
export {
  buildTransferRouter,
  buildAdminTransferRouter,
  default,
} from './interface/Transfer.routes.js';
