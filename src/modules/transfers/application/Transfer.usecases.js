import mongoose from 'mongoose';
import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
  ValidationException,
} from '../../../shared/domain/AppError.js';
import { logger } from '../../../shared/observability/logger.js';
import { debitWithdrawableWallet } from '../../billing/application/Deposit.usecases.js';
import {
  TRANSFER_CURRENCY,
  TRANSFER_LIMITS,
  buildDisplayName,
  maskEmail,
  maskPhone,
  normalizeRecipientQuery,
  normalizeTransferAmount,
  normalizeTransferNote,
  recipientFilter,
  startOfLagosDay,
  transferReference,
} from '../domain/Transfer.js';
import {
  PartnersModel,
  TransactionModel,
  WalletTransferModel,
  runMoneyTransaction,
} from '../infrastructure/Transfer.models.js';
import { partnerCapabilities } from '../../identity-access/domain/PartnerCapabilities.js';

const PARTNER_FIELDS = 'name surname username email phone balance bonusBalance accountState kycStatus suspendedAt role';

const availableCash = (partner) => Math.max(
  0,
  Number(partner?.balance ?? 0) - Math.max(0, Number(partner?.bonusBalance ?? 0)),
);

const findPartner = async (partners, partnerId, session = null, fields = PARTNER_FIELDS) => {
  const query = partners.findById(partnerId).select(fields);
  if (session && typeof query.session === 'function') query.session(session);
  return query.lean();
};

const assertCanSend = (sender) => {
  if (!sender) throw new NotFoundException('Account not found');
  const capabilities = partnerCapabilities(sender);
  if (capabilities.suspended) throw new ForbiddenException('Your account is suspended');
  if (!capabilities.activated) {
    throw new ForbiddenException('Activate your partner account before sending money');
  }
  if (!capabilities.kycVerified) {
    throw new ForbiddenException('Complete identity verification before sending money');
  }
  if (!capabilities.canTransferOut) {
    throw new ForbiddenException('Activate your partner account before sending money');
  }
};

const assertCanReceive = (recipient) => {
  if (!recipient) throw new NotFoundException('Recipient not found');
  if (recipient.suspendedAt) throw new ConflictException('This account cannot receive transfers right now');
  if (!['member', 'partner'].includes(String(recipient.accountState ?? 'member'))) {
    throw new ConflictException('This account cannot receive transfers right now');
  }
};

const shapeTransfer = (transfer) => {
  if (!transfer) return null;
  return {
    id: String(transfer._id ?? transfer.id),
    reference: String(transfer.reference),
    status: String(transfer.status),
    currency: transfer.currency ?? TRANSFER_CURRENCY,
    amountNgn: Number(transfer.amountNgn ?? 0),
    feeNgn: Number(transfer.feeNgn ?? 0),
    note: transfer.note ?? '',
    sender: {
      id: String(transfer.senderId),
      name: transfer.senderSnapshot?.name ?? '',
      username: transfer.senderSnapshot?.username ?? '',
    },
    recipient: {
      id: String(transfer.recipientId),
      name: transfer.recipientSnapshot?.name ?? '',
      username: transfer.recipientSnapshot?.username ?? '',
    },
    senderBalanceAfter: transfer.senderBalanceAfter ?? null,
    recipientBalanceAfter: transfer.recipientBalanceAfter ?? null,
    createdAt: transfer.createdAt ?? transfer.completedAt ?? null,
    completedAt: transfer.completedAt ?? transfer.createdAt ?? null,
    reversedAt: transfer.reversedAt ?? null,
  };
};

const isDuplicateKey = (error) => error?.code === 11000;
const isTransient = (error) => (
  error?.hasErrorLabel?.('TransientTransactionError') === true
  || error?.code === 112
  || /WriteConflict|TransientTransactionError|TransactionTooLarge/i.test(error?.message ?? '')
);

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** GET /v1/wallet/transfer/context - authoritative sendable cash + limits. */
export class GetTransferContextUseCase {
  constructor({ partners = PartnersModel } = {}) {
    this.partners = partners;
  }

  async execute({ partnerId } = {}) {
    const sender = await findPartner(this.partners, partnerId);
    if (!sender) throw new NotFoundException('Account not found');
    const balanceNgn = Math.max(0, Number(sender.balance ?? 0));
    const bonusBalanceNgn = Math.max(0, Number(sender.bonusBalance ?? 0));
    const availableNgn = availableCash(sender);
    const capabilities = partnerCapabilities(sender);
    let canSend = true;
    let reason = '';
    if (capabilities.suspended) {
      canSend = false;
      reason = 'Your account is suspended.';
    } else if (!capabilities.activated) {
      canSend = false;
      reason = 'Activate your partner account to send money.';
    } else if (!capabilities.kycVerified) {
      canSend = false;
      reason = 'Complete identity verification to send money.';
    } else if (!capabilities.canTransferOut) {
      canSend = false;
      reason = 'Activate your partner account to send money.';
    } else if (availableNgn < TRANSFER_LIMITS.minNgn) {
      canSend = false;
      reason = `You need at least ₦${TRANSFER_LIMITS.minNgn.toLocaleString()} in available cash.`;
    }
    return {
      currency: TRANSFER_CURRENCY,
      balanceNgn,
      bonusBalanceNgn,
      availableNgn,
      minNgn: TRANSFER_LIMITS.minNgn,
      maxNgn: TRANSFER_LIMITS.maxNgn,
      dailyLimitNgn: TRANSFER_LIMITS.dailyNgn,
      feeNgn: 0,
      canSend,
      reason,
    };
  }
}

/** GET /v1/wallet/transfer/recipients?q= - exact match, masked contact hint. */
export class LookupTransferRecipientUseCase {
  constructor({ partners = PartnersModel } = {}) {
    this.partners = partners;
  }

  async execute({ partnerId, query } = {}) {
    const normalized = normalizeRecipientQuery(query);
    const filter = recipientFilter(normalized);
    const recipient = await this.partners
      .findOne({ ...filter, suspendedAt: null })
      .select('name surname username email phone profileImage lastSeenAt accountState kycStatus')
      .lean();
    if (!recipient) return { match: null };
    const emailMatch = normalized.kind === 'email';
    const phoneMatch = normalized.kind === 'phone';
    const contactHint = emailMatch
      ? maskEmail(recipient.email)
      : phoneMatch
        ? maskPhone(recipient.phone)
        : '';
    return {
      match: {
        id: String(recipient._id ?? recipient.id),
        name: buildDisplayName(recipient),
        username: recipient.username ?? '',
        accountState: recipient.accountState ?? 'member',
        photo: recipient.profileImage ? String(recipient.profileImage) : null,
        lastSeenAt: recipient.lastSeenAt
          ? new Date(recipient.lastSeenAt).toISOString()
          : null,
        contactHint,
        matchType: emailMatch ? 'email' : phoneMatch ? 'phone' : 'username',
        isSelf: String(recipient._id ?? recipient.id) === String(partnerId ?? ''),
      },
    };
  }
}

/**
 * POST /v1/wallet/transfers - move settled cash between two live accounts.
 *
 * The sender debit is cash-only (bonus excluded). The recipient credit always
 * increases ordinary `balance`, never `bonusBalance`, so the received money is
 * immediately withdrawable and usable for activation or any normal spend.
 */
export class CreateTransferUseCase {
  constructor({
    partners = PartnersModel,
    transactions = TransactionModel,
    transfers = WalletTransferModel,
    debitWithdrawable = debitWithdrawableWallet,
    withMoneyTransaction = runMoneyTransaction,
    notifier = null,
    now = () => new Date(),
  } = {}) {
    Object.assign(this, { partners, transactions, transfers, debitWithdrawable, withMoneyTransaction, notifier, now });
  }

  async execute({
    senderId,
    recipient: recipientQuery,
    amountNgn,
    note = '',
    idempotencyKey,
    requestId = null,
    ip = null,
    userAgent = null,
  } = {}) {
    const key = String(idempotencyKey ?? '').trim();
    if (key.length < 8 || key.length > 100) {
      throw new ValidationException('A valid Idempotency-Key is required for transfers');
    }
    const amount = normalizeTransferAmount(amountNgn);
    const cleanNote = normalizeTransferNote(note);
    const normalized = normalizeRecipientQuery(recipientQuery);

    const existing = await this.transfers.findOne({ senderId, idempotencyKey: key }).lean();
    if (existing) return shapeTransfer(existing);

    const senderPreview = await findPartner(this.partners, senderId);
    assertCanSend(senderPreview);
    const recipientPreview = await this.partners
      .findOne({ ...recipientFilter(normalized), suspendedAt: null })
      .select(PARTNER_FIELDS)
      .lean();
    assertCanReceive(recipientPreview);
    if (String(recipientPreview._id ?? recipientPreview.id) === String(senderId)) {
      throw new ValidationException('You cannot send money to yourself');
    }
    if (availableCash(senderPreview) < amount) {
      throw new ConflictException(
        `You can send up to ₦${availableCash(senderPreview).toLocaleString()}. Platform bonuses cannot be transferred.`,
      );
    }

    const now = this.now();
    const reference = transferReference(now.getTime());
    const transferId = new mongoose.Types.ObjectId();
    let lastError = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const outcome = await this.withMoneyTransaction(async (session) => {
          const sender = await findPartner(this.partners, senderId, session);
          assertCanSend(sender);

          const recipient = await findPartner(
            this.partners,
            recipientPreview._id ?? recipientPreview.id,
            session,
          );
          assertCanReceive(recipient);
          if (String(recipient._id ?? recipient.id) === String(senderId)) {
            throw new ValidationException('You cannot send money to yourself');
          }

          const sendable = availableCash(sender);
          if (sendable < amount) {
            throw new ConflictException(
              `You can send up to ₦${sendable.toLocaleString()}. Platform bonuses cannot be transferred.`,
            );
          }

          const dailyRows = await this.transfers
            .find({
              senderId,
              status: 'completed',
              createdAt: { $gte: startOfLagosDay(now) },
            })
            .select('amountNgn')
            .session(session)
            .lean();
          const sentToday = (dailyRows ?? []).reduce((sum, row) => sum + Number(row.amountNgn ?? 0), 0);
          if (sentToday + amount > TRANSFER_LIMITS.dailyNgn) {
            const remaining = Math.max(0, TRANSFER_LIMITS.dailyNgn - sentToday);
            throw new ConflictException(
              `Your daily transfer limit is ₦${TRANSFER_LIMITS.dailyNgn.toLocaleString()}. You can send ₦${remaining.toLocaleString()} more today.`,
            );
          }

          const debit = await this.debitWithdrawable(
            { partners: this.partners },
            { partnerId: senderId, amountNgn: amount },
            { session },
          );
          if (debit.insufficient || !debit.partner) {
            const available = debit.withdrawable ?? availableCash(sender);
            throw new ConflictException(
              `You can send up to ₦${Number(available).toLocaleString()}. Platform bonuses cannot be transferred.`,
            );
          }

          const creditQuery = this.partners.findOneAndUpdate(
            { _id: recipient._id ?? recipient.id, suspendedAt: null },
            { $inc: { balance: amount } },
            { new: true, session },
          );
          const credited = await creditQuery.lean();
          if (!credited) {
            throw new ConflictException('Recipient could not receive this transfer right now');
          }

          const senderName = buildDisplayName(sender);
          const recipientName = buildDisplayName(recipient);
          const senderBalanceAfter = Number(debit.partner.balance ?? 0);
          const recipientBalanceAfter = Number(credited.balance ?? 0);
          const senderBalanceBefore = senderBalanceAfter + amount;
          const recipientBalanceBefore = recipientBalanceAfter - amount;

          const rows = await this.transactions.create([
            {
              partnerId: senderId,
              amount,
              bonusAmount: 0,
              balanceBefore: senderBalanceBefore,
              balanceAfter: senderBalanceAfter,
              reference,
              status: 'Completed',
              paymentMethod: 'Wallet transfer',
              transactionType: 'Debit',
              transferId,
              counterpartyId: recipient._id ?? recipient.id,
              counterpartyName: recipientName,
              counterpartyUsername: recipient.username ?? null,
              direction: 'out',
              note: cleanNote || null,
            },
            {
              partnerId: recipient._id ?? recipient.id,
              amount,
              bonusAmount: 0,
              balanceBefore: recipientBalanceBefore,
              balanceAfter: recipientBalanceAfter,
              reference,
              status: 'Completed',
              paymentMethod: 'Wallet transfer',
              transactionType: 'Credit',
              transferId,
              counterpartyId: senderId,
              counterpartyName: senderName,
              counterpartyUsername: sender.username ?? null,
              direction: 'in',
              note: cleanNote || null,
            },
          ], { session });

          const created = await this.transfers.create([{
            _id: transferId,
            reference,
            senderId,
            recipientId: recipient._id ?? recipient.id,
            amountNgn: amount,
            feeNgn: 0,
            currency: TRANSFER_CURRENCY,
            note: cleanNote,
            status: 'completed',
            idempotencyKey: key,
            senderBalanceBefore,
            senderBalanceAfter,
            recipientBalanceBefore,
            recipientBalanceAfter,
            senderSnapshot: { name: senderName, username: sender.username ?? '' },
            recipientSnapshot: { name: recipientName, username: recipient.username ?? '' },
            transactionIds: (rows ?? []).map((row) => row._id),
            requestId,
            ip,
            userAgent: String(userAgent ?? '').slice(0, 300) || null,
            completedAt: now,
          }], { session });

          return {
            transfer: Array.isArray(created) ? created[0] : created,
            sender,
            recipient,
          };
        });

        if (this.notifier?.notifyCompleted) {
          await this.notifier.notifyCompleted(outcome).catch((error) => {
            logger.warn('transfer_notify_failed', { reference, error: error?.message ?? String(error) });
          });
        }
        logger.info('money_action', {
          action: 'wallet.transfer.send',
          senderId: String(senderId),
          recipientId: String(recipientPreview._id ?? recipientPreview.id),
          amountNgn: amount,
          reference,
          requestId,
        });
        return shapeTransfer(outcome.transfer);
      } catch (error) {
        lastError = error;
        if (isDuplicateKey(error)) {
          const duplicate = await this.transfers.findOne({ senderId, idempotencyKey: key }).lean();
          if (duplicate) return shapeTransfer(duplicate);
        }
        if (isTransient(error) && attempt < 2) {
          await delay(40 * (attempt + 1));
          continue;
        }
        throw error;
      }
    }
    throw lastError ?? new ConflictException('Could not complete the transfer — try again');
  }
}

/** GET /v1/wallet/transfers/:reference - owner-scoped receipt. */
export class GetTransferUseCase {
  constructor({ transfers = WalletTransferModel } = {}) {
    this.transfers = transfers;
  }

  async execute({ partnerId, reference } = {}) {
    const ref = String(reference ?? '').trim();
    if (!ref) throw new ValidationException('Transfer reference is required');
    const transfer = await this.transfers.findOne({
      reference: ref,
      $or: [{ senderId: partnerId }, { recipientId: partnerId }],
    }).lean();
    if (!transfer) throw new NotFoundException('Transfer not found');
    return shapeTransfer(transfer);
  }
}

/** POST /v1/admin/wallet/transfers/:reference/reverse - support reversal. */
export class ReverseTransferUseCase {
  constructor({
    partners = PartnersModel,
    transactions = TransactionModel,
    transfers = WalletTransferModel,
    debitWithdrawable = debitWithdrawableWallet,
    withMoneyTransaction = runMoneyTransaction,
    notifier = null,
    now = () => new Date(),
  } = {}) {
    Object.assign(this, { partners, transactions, transfers, debitWithdrawable, withMoneyTransaction, notifier, now });
  }

  async execute({ adminId, reference, reason } = {}) {
    const ref = String(reference ?? '').trim();
    const cleanReason = String(reason ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);
    if (!ref) throw new ValidationException('Transfer reference is required');
    if (cleanReason.length < 5) throw new ValidationException('Enter a reversal reason');

    const outcome = await this.withMoneyTransaction(async (session) => {
      const transfer = await this.transfers.findOne({ reference: ref }).session(session).lean();
      if (!transfer) throw new NotFoundException('Transfer not found');
      if (transfer.status === 'reversed') return { transfer, reversed: false };

      const sender = await findPartner(this.partners, transfer.senderId, session);
      const recipient = await findPartner(this.partners, transfer.recipientId, session);
      if (!sender || !recipient) throw new NotFoundException('Transfer account not found');

      const debit = await this.debitWithdrawable(
        { partners: this.partners },
        { partnerId: transfer.recipientId, amountNgn: Number(transfer.amountNgn) },
        { session },
      );
      if (debit.insufficient || !debit.partner) {
        throw new ConflictException(
          'The recipient no longer has enough withdrawable cash to reverse this transfer. Escalate to support.',
        );
      }

      const credited = await this.partners.findOneAndUpdate(
        { _id: transfer.senderId, suspendedAt: null },
        { $inc: { balance: Number(transfer.amountNgn) } },
        { new: true, session },
      ).lean();
      if (!credited) throw new ConflictException('Sender account could not be credited');

      const reversalReference = `${ref}-RV`;
      const transferObjectId = transfer._id ?? transfer.id;
      const rows = await this.transactions.create([
        {
          partnerId: transfer.recipientId,
          amount: Number(transfer.amountNgn),
          bonusAmount: 0,
          balanceBefore: Number(debit.partner.balance ?? 0) + Number(transfer.amountNgn),
          balanceAfter: Number(debit.partner.balance ?? 0),
          reference: reversalReference,
          status: 'Completed',
          paymentMethod: 'Wallet transfer reversal',
          transactionType: 'Debit',
          transferId: transferObjectId,
          counterpartyId: transfer.senderId,
          counterpartyName: transfer.senderSnapshot?.name ?? '',
          counterpartyUsername: transfer.senderSnapshot?.username ?? null,
          direction: 'out',
          note: `Reversal: ${cleanReason}`,
        },
        {
          partnerId: transfer.senderId,
          amount: Number(transfer.amountNgn),
          bonusAmount: 0,
          balanceBefore: Number(credited.balance ?? 0) - Number(transfer.amountNgn),
          balanceAfter: Number(credited.balance ?? 0),
          reference: reversalReference,
          status: 'Completed',
          paymentMethod: 'Wallet transfer reversal',
          transactionType: 'Credit',
          transferId: transferObjectId,
          counterpartyId: transfer.recipientId,
          counterpartyName: transfer.recipientSnapshot?.name ?? '',
          counterpartyUsername: transfer.recipientSnapshot?.username ?? null,
          direction: 'in',
          note: `Reversal: ${cleanReason}`,
        },
      ], { session });

      const updated = await this.transfers.findOneAndUpdate(
        { _id: transferObjectId, status: 'completed' },
        {
          $set: {
            status: 'reversed',
            reversedAt: this.now(),
            reversedBy: adminId,
            reversalReason: cleanReason,
            reversalTransactionIds: (rows ?? []).map((row) => row._id),
          },
        },
        { new: true, session },
      ).lean();
      return { transfer: updated ?? transfer, reversed: true, sender, recipient };
    });

    if (outcome.reversed && this.notifier?.notifyReversed) {
      await this.notifier.notifyReversed(outcome).catch(() => null);
    }
    return shapeTransfer(outcome.transfer);
  }
}
