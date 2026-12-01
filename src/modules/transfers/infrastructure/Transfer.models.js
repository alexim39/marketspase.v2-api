import mongoose from 'mongoose';
import { ServiceUnavailableException } from '../../../shared/domain/AppError.js';
import { PartnersModel } from '../../../apps/partner/models/partner.model.js';
import { TransactionModel } from '../../../apps/transaction/models/transaction.model.js';

export { PartnersModel, TransactionModel };

const transferSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true, index: true },
    senderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', required: true, index: true },
    amountNgn: { type: Number, required: true, min: 0.01 },
    feeNgn: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: 'NGN' },
    note: { type: String, default: '', maxlength: 140 },
    status: { type: String, enum: ['completed', 'reversed'], default: 'completed', index: true },
    idempotencyKey: { type: String, default: null, maxlength: 100 },
    senderBalanceBefore: { type: Number, default: null },
    senderBalanceAfter: { type: Number, default: null },
    recipientBalanceBefore: { type: Number, default: null },
    recipientBalanceAfter: { type: Number, default: null },
    senderSnapshot: {
      name: { type: String, default: '' },
      username: { type: String, default: '' },
    },
    recipientSnapshot: {
      name: { type: String, default: '' },
      username: { type: String, default: '' },
    },
    transactionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' }],
    reversalTransactionIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Transaction' }],
    requestId: { type: String, default: null },
    ip: { type: String, default: null },
    userAgent: { type: String, default: null },
    completedAt: { type: Date, default: Date.now },
    reversedAt: { type: Date, default: null },
    reversedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Partner', default: null },
    reversalReason: { type: String, default: null, maxlength: 300 },
  },
  { timestamps: true },
);

transferSchema.index({ senderId: 1, createdAt: -1 });
transferSchema.index({ recipientId: 1, createdAt: -1 });
transferSchema.index(
  { senderId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } },
);

export const WalletTransferModel = mongoose.models.WalletTransfer
  ?? mongoose.model('WalletTransfer', transferSchema);

/**
 * Money movements must fail closed when Mongo cannot provide a transaction.
 * The generic billing helper falls back to non-transactional execution; that
 * is acceptable for some flows but never for a wallet-to-wallet transfer.
 */
export const runMoneyTransaction = async (fn) => {
  if (mongoose.connection?.readyState !== 1) {
    throw new ServiceUnavailableException('Transfers are temporarily unavailable');
  }
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(async () => {
      result = await fn(session);
    }, {
      readConcern: { level: 'snapshot' },
      writeConcern: { w: 'majority' },
    });
    return result;
  } finally {
    await session.endSession();
  }
};
