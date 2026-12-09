import { AppError, ConflictException, NotFoundException, ValidationException } from '../../../shared/domain/AppError.js';
import { assertDepositAmount, newDepositReference, toKobo } from '../domain/Deposit.js';
import { DepositIntentModel } from '../infrastructure/Deposit.mongo.model.js';
import { PartnersModel, TransactionModel, runInTransaction } from '../infrastructure/Billing.models.js';
import { creditPartnerWallet } from './Deposit.usecases.js';
import { verifyPaystackSignature } from '../infrastructure/PaystackClient.js';
import {
  markProviderEventProcessed,
  wasProviderEventProcessed,
} from '../infrastructure/ProviderEvent.mongo.model.js';

const TERMINAL_FAILURE = new Set(['failed', 'reversed']);
// Paystack marks an expired bank-transfer checkout `abandoned`, but a
// transfer initiated before expiry can still settle afterwards. Keep the
// intent open for a full day before closing it; the webhook can still credit
// a genuinely late success in that window.
const ABANDONED_GRACE_MS = 24 * 60 * 60 * 1000;

/** Atomically claim a Paystack charge and credit the wallet exactly once. */
export const creditPaystackIntent = async ({ deposits, intent, payload, notifier = null }) => {
  const claimed = await runInTransaction(async (session) => {
    const opt = session ? { session } : {};
    // Only open intents can be claimed. A closed (`failed`) intent must never
    // be revived automatically: a late success is an anomaly for review.
    const doc = await deposits.findOneAndUpdate(
      { _id: intent._id, status: { $in: ['created', 'pending'] } },
      { $set: { status: 'success', creditedAt: new Date(), lastCallback: payload } },
      { new: false, ...opt },
    ).lean();
    if (!doc) return null;
    const credit = await creditPartnerWallet(
      { partners: PartnersModel, transactions: TransactionModel },
      {
        partnerId: doc.partnerId,
        amountNgn: doc.amountNgn,
        paymentMethod: 'Paystack Deposit',
        reference: doc.reference,
      },
      opt,
    );
    return { doc, credit };
  });

  if (notifier && claimed) {
    await notifier(claimed.doc.partnerId, claimed.doc.amountNgn, claimed.doc.reference).catch(() => null);
  }
  if (!claimed) {
    const current = await deposits.findById(intent._id).lean().catch(() => null);
    if (current?.status === 'success') {
      return {
        status: 'success',
        deduped: true,
        reference: intent.reference,
        amountNgn: current.amountNgn ?? intent.amountNgn ?? null,
        balance: null,
        partnerId: current.partnerId ?? null,
      };
    }
    return {
      status: 'review',
      deduped: false,
      reviewRequired: true,
      reason: current?.status ? `closed-${current.status}` : 'missing-intent',
      reference: intent.reference,
      amountNgn: current?.amountNgn ?? intent.amountNgn ?? null,
      balance: null,
      partnerId: current?.partnerId ?? null,
    };
  }
  return {
    status: 'success',
    deduped: false,
    reference: intent.reference,
    amountNgn: claimed.doc.amountNgn ?? intent.amountNgn ?? null,
    balance: claimed.credit?.balance ?? null,
    partnerId: claimed.doc.partnerId ?? null,
  };
};

/**
 * POST /v1/billing/deposit/paystack/init — hosted Paystack checkout.
 * Amount, reference and callback are all server-owned.
 */
export class InitPaystackDepositUseCase {
  constructor({ deposits, paystack, partners, urls } = {}) {
    this.deposits = deposits ?? DepositIntentModel;
    this.paystack = paystack;
    this.partners = partners ?? PartnersModel;
    this.urls = urls ?? {};
  }

  async execute({ partnerId, amountNgn, contact = {} }) {
    const amount = assertDepositAmount(amountNgn);
    if (!this.paystack?.enabled) {
      throw new AppError('Paystack deposits are not available right now', 503, 'PAYSTACK_DISABLED');
    }
    const member = await this.partners.findById(partnerId).select('name surname username email phone').lean();
    if (!member) throw new NotFoundException('Partner not found');

    const amountKobo = toKobo(amount);
    let reference = newDepositReference();
    let intent = await this.deposits.create({
      reference,
      partnerId,
      amountNgn: amount,
      amountKobo,
      method: 'paystack',
      status: 'created',
    }).catch(async (err) => {
      if (err?.code !== 11000) throw err;
      reference = newDepositReference();
      return this.deposits.create({
        reference, partnerId, amountNgn: amount, amountKobo, method: 'paystack', status: 'created',
      });
    });

    const name = [member.name, member.surname].filter(Boolean).join(' ') || member.username || 'Partner';
    const email = String(contact.email ?? member.email ?? '').trim();
    if (!email) {
      await this.deposits.updateOne({ _id: intent._id }, { $set: { status: 'failed' } }).catch(() => null);
      throw new ValidationException('Add an email address before paying');
    }

    let opened;
    try {
      opened = await this.paystack.initialize({
        reference,
        amountKobo,
        email,
        callbackUrl: this.urls.returnUrl
          ? `${this.urls.returnUrl}?reference=${encodeURIComponent(reference)}`
          : undefined,
        metadata: {
          partnerId: String(partnerId),
          name: contact.name ?? name,
          phone: contact.phone ?? member.phone ?? '',
          product: 'wallet-top-up',
        },
      });
    } catch (err) {
      await this.deposits.updateOne({ _id: intent._id }, { $set: { status: 'failed' } }).catch(() => null);
      throw new ValidationException(`Could not open Paystack checkout: ${err?.message ?? 'provider error'}`);
    }

    intent = await this.deposits.findByIdAndUpdate(
      intent._id,
      {
        $set: {
          status: 'pending',
          accessCode: opened.accessCode,
          authorizationUrl: opened.authorizationUrl,
          orderNo: opened.reference ?? reference,
        },
      },
      { new: true },
    );

    return {
      reference,
      checkoutUrl: opened.authorizationUrl,
      amountNgn: amount,
      accessCode: opened.accessCode,
      expiresInMinutes: 30,
      intent: { id: String(intent._id), status: intent.status },
    };
  }
}

/**
 * POST /v1/billing/deposit/paystack/webhook — public, signature-verified.
 * Paystack retries failed pushes; only a bad signature or unknown reference
 * gets a non-2xx response.
 */
export class HandlePaystackWebhookUseCase {
  constructor({ deposits, paystack, notifier = null, transferHandler = null, storeOrderHandler = null } = {}) {
    this.deposits = deposits ?? DepositIntentModel;
    this.paystack = paystack;
    this.notifier = notifier;
    this.transferHandler = transferHandler;
    this.storeOrderHandler = storeOrderHandler;
  }

  async execute({ payload, rawBody, signature }) {
    if (!verifyPaystackSignature(rawBody, signature, this.paystack?.secretKey)) {
      const err = new Error('Invalid Paystack webhook signature');
      err.code = 'BAD_SIGNATURE';
      throw err;
    }
    const event = String(payload?.event ?? '');
    const eventId = String(payload?.data?.id ?? payload?.data?.reference ?? '');
    if (eventId && await wasProviderEventProcessed({ provider: 'paystack', eventId }).catch(() => false)) {
      return { status: 'deduped', event, eventId };
    }
    if (event.startsWith('transfer.')) {
      if (!this.transferHandler) return { status: 'ignored', event };
      const result = await this.transferHandler.execute({ payload });
      await markProviderEventProcessed({ provider: 'paystack', eventId, event }).catch(() => null);
      return { ...result, eventId };
    }
    if (event !== 'charge.success') return { status: 'ignored', event };

    const data = payload?.data ?? {};
    const reference = String(data.reference ?? '');
    const intent = await this.deposits.findOne({ reference, method: 'paystack' }).lean();
    if (!intent) {
      // Paystack has one account-wide webhook URL. Store orders and wallet
      // deposits share it, so hand unknown references to the store handler
      // before treating the event as an error.
      if (this.storeOrderHandler) {
        const storeResult = await this.storeOrderHandler.execute({
          payload,
          rawBody,
          signature,
        });
        if (storeResult?.handled) return storeResult;
      }
      const err = new Error(`Unknown Paystack reference ${reference}`);
      err.code = 'UNKNOWN_REFERENCE';
      throw err;
    }
    if (intent.status === 'success') {
      await markProviderEventProcessed({ provider: 'paystack', eventId, event }).catch(() => null);
      return { status: 'success', deduped: true, reference, eventId };
    }

    // Cross-check the signed event against Paystack before moving money.
    let live;
    try {
      live = await this.paystack.verify(reference);
    } catch (err) {
      console.error(`[paystack] verify failed for ${reference}: ${err?.message ?? err}`);
      throw err;
    }
    if (String(live?.status ?? '').toLowerCase() !== 'success') {
      await markProviderEventProcessed({ provider: 'paystack', eventId, event }).catch(() => null);
      return { status: 'pending', reference, eventId };
    }
    if (Number(live.amount) !== Number(intent.amountKobo) || String(live.currency ?? 'NGN').toUpperCase() !== 'NGN') {
      const err = new Error('Paystack amount or currency does not match the deposit intent');
      err.code = 'AMOUNT_MISMATCH';
      throw err;
    }

    const payloadForStore = { event, data: live };
    const result = await creditPaystackIntent({
      deposits: this.deposits,
      intent,
      payload: payloadForStore,
      notifier: this.notifier,
    });
    await markProviderEventProcessed({ provider: 'paystack', eventId, event }).catch(() => null);
    return { ...result, eventId };
  }
}

/** GET /v1/billing/deposit/status — confirms and credits a Paystack intent. */
export class PaystackDepositStatusUseCase {
  constructor({ deposits, paystack, notifier = null } = {}) {
    this.deposits = deposits ?? DepositIntentModel;
    this.paystack = paystack;
    this.notifier = notifier;
  }

  async execute({ partnerId, reference }) {
    const intent = await this.deposits.findOne({
      reference: String(reference ?? ''),
      partnerId,
      method: 'paystack',
    }).lean();
    if (!intent) throw new NotFoundException('Deposit not found');

    let live = null;
    if (intent.status !== 'success' && this.paystack?.enabled) {
      try {
        live = await this.paystack.verify(intent.reference);
      } catch {
        live = null;
      }
    }

    const liveStatus = String(live?.status ?? '').toLowerCase();

    if (live && liveStatus === 'success') {
      if (Number(live.amount) !== Number(intent.amountKobo) || String(live.currency ?? 'NGN').toUpperCase() !== 'NGN') {
        throw new ConflictException('Paystack amount or currency does not match this deposit');
      }
      const credited = await creditPaystackIntent({
        deposits: this.deposits,
        intent,
        payload: { event: 'charge.success', data: live },
        notifier: this.notifier,
      });
      if (credited.status === 'review') {
        // The charge succeeded at Paystack but this intent was already closed
        // (for example, an expiry sweep). Never auto-credit a closed deposit:
        // keep the status pending so it is visible for manual review.
        return {
          reference: intent.reference,
          status: 'pending',
          reviewRequired: true,
          amountNgn: intent.amountNgn,
          orderNo: intent.orderNo ?? null,
          creditedAt: null,
          liveStatus: 'SUCCESS',
        };
      }
      return {
        reference: intent.reference,
        status: 'success',
        amountNgn: intent.amountNgn,
        orderNo: intent.orderNo ?? null,
        creditedAt: intent.creditedAt ?? new Date().toISOString(),
        liveStatus: 'SUCCESS',
      };
    }

    const abandonedExpired = liveStatus === 'abandoned'
      && intent.createdAt
      && Date.now() - new Date(intent.createdAt).getTime() >= ABANDONED_GRACE_MS;
    const closed = TERMINAL_FAILURE.has(liveStatus) || abandonedExpired;

    if (live && closed) {
      await this.deposits.updateOne(
        { _id: intent._id, status: { $in: ['created', 'pending'] } },
        { $set: { status: 'failed', lastCallback: { data: live } } },
      ).catch(() => null);
    }

    return {
      reference: intent.reference,
      status: closed ? 'failed' : intent.status,
      amountNgn: intent.amountNgn,
      orderNo: intent.orderNo ?? null,
      creditedAt: intent.creditedAt ?? null,
      liveStatus: live?.status ? String(live.status).toUpperCase() : null,
    };
  }
}
