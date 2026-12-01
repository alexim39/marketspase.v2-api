// models/transaction.js
import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema({
  partnerId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'partner',
    required: true,
  },
  amount: Number,
  // Portion of this movement that belongs to the non-withdrawable bonus
  // bucket (credits) or was paid from it (debits/refunds).
  bonusAmount: { type: Number, default: 0, min: 0 },
  // Immutable wallet snapshot for disputes and reconciliation.
  balanceBefore: { type: Number, default: null },
  balanceAfter: { type: Number, default: null },
  reference: String,
  status: String,
  paymentMethod: String,
  transactionType: String,
  // Wallet-to-wallet transfer metadata. Legacy rows leave these unset.
  transferId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'WalletTransfer',
    default: null,
    index: true,
  },
  counterpartyId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Partner',
    default: null,
  },
  counterpartyName: { type: String, default: null },
  counterpartyUsername: { type: String, default: null },
  // Unset on legacy rows and non-transfer transactions. A `null` default
  // would fail enum validation on every ordinary wallet insert.
  direction: { type: String, enum: ['in', 'out'], default: undefined },
  note: { type: String, default: null, maxlength: 140 },
  // Withdrawal destination — stored on the record (previously email-only,
  // leaving the admin queue blind about where to pay). Absent on legacy rows.
  bank: { type: String, default: null },
  bankCode: { type: String, default: null },
  accountNumber: { type: String, default: null },
  accountLast4: { type: String, default: null },
  accountName: { type: String, default: null },
  // Automatic Paystack payout state. Manual/legacy rows leave these null.
  payoutMode: { type: String, enum: ['automatic', 'manual'], default: undefined },
  transferRecipientCode: { type: String, default: null },
  transferCode: { type: String, default: null },
  transferStatus: { type: String, default: null },
  payoutInitiatedAt: { type: Date, default: null },
  payoutCompletedAt: { type: Date, default: null },
  payoutFailureReason: { type: String, default: null },
  // Admin decision audit (withdrawals + any approved flow).
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'partner', default: null },
  decidedAt: { type: Date, default: null },
  decisionNote: { type: String, default: null },
  date: {
    type: Date,
    default: Date.now,
  },
  // Other transaction details...
});

// Reconcile job lookup: Pending automatic withdrawals by initiation time.
transactionSchema.index({ paymentMethod: 1, status: 1, payoutMode: 1, payoutInitiatedAt: 1 });
transactionSchema.index({ partnerId: 1, date: -1 });
transactionSchema.index({ partnerId: 1, createdAt: -1 });
transactionSchema.index({ reference: 1 });
transactionSchema.index({ date: -1 });
transactionSchema.index({ transactionType: 1, status: 1, paymentMethod: 1, date: -1 });

export const TransactionModel = mongoose.model('Transaction', transactionSchema);
