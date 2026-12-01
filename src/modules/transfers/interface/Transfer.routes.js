import express from 'express';
import { z } from 'zod';
import { validate } from '../../../shared/http/validate.js';
import { requireAuth } from '../../../shared/http/requireAuth.js';
import { rateLimit, userKey } from '../../../shared/http/rateLimit.js';
import { mongoRateLimit } from '../../../shared/http/mongoRateLimit.js';
import { idempotency } from '../../../shared/http/idempotency.js';
import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { requireRole } from '../../identity-access/interface/RequireRole.js';
import { ConfirmPasswordUseCase } from '../../identity-access/application/ConfirmPassword.usecase.js';
import { MongoPartnerRepository } from '../../identity-access/infrastructure/Auth.mongo.repository.js';
import { BcryptPasswordHasher } from '../../identity-access/infrastructure/Auth.crypto.js';
import { NotificationDeliveryService } from '../../notifications/application/NotificationDelivery.js';
import { NotifyUseCase } from '../../notifications/application/NotificationsCenter.usecases.js';
import { MongoStoredNotificationStore } from '../../notifications/infrastructure/StoredNotifications.mongo.repository.js';
import { buildSmsSender } from '../../notifications/infrastructure/SmsSender.js';
import { buildPushSender } from '../../notifications/infrastructure/PushSender.js';
import { MongoOutbox } from '../../../shared/outbox/Outbox.mongo.model.js';
import { sendEmail } from '../../../services/emailService.js';
import { env } from '../../../shared/config/env.js';
import { TRANSFER_LIMITS } from '../domain/Transfer.js';
import {
  CreateTransferUseCase,
  GetTransferContextUseCase,
  GetTransferUseCase,
  LookupTransferRecipientUseCase,
  ReverseTransferUseCase,
} from '../application/Transfer.usecases.js';
import { TransferNotifier } from '../application/Transfer.notifier.js';
import { makeTransferController } from './Transfer.controller.js';

const TransferSchema = z.object({
  recipient: z.string().trim().min(3).max(120),
  amountNgn: z.number().min(TRANSFER_LIMITS.minNgn).max(TRANSFER_LIMITS.maxNgn),
  note: z.string().trim().max(140).optional().default(''),
  password: z.string().min(1).max(128),
});

const RecipientQuery = z.object({
  q: z.string().trim().min(3).max(120),
});

const TransferReferenceParam = z.object({
  reference: z.string().trim().regex(/^TRF[A-Z0-9-]{4,80}$/i, 'Invalid transfer reference'),
});

const ReverseSchema = z.object({
  reason: z.string().trim().min(5).max(300),
});

const buildNotifier = (deps) => {
  if (deps.notifier) return deps.notifier;
  if (deps.delivery) return new TransferNotifier({ delivery: deps.delivery });
  const stored = deps.stored ?? new MongoStoredNotificationStore();
  const delivery = new NotificationDeliveryService({
    stored,
    notify: new NotifyUseCase({ stored }),
    mail: deps.mail ?? sendEmail,
    sms: deps.sms ?? buildSmsSender(env.sms),
    push: deps.push ?? buildPushSender(env.push, env.appBaseUrl),
    outbox: deps.outbox ?? new MongoOutbox(),
  });
  return new TransferNotifier({ delivery });
};

const buildPasswordConfirmation = (deps) => deps.confirmPassword ?? new ConfirmPasswordUseCase({
  partners: deps.partners ?? new MongoPartnerRepository(),
  hasher: deps.hasher ?? new BcryptPasswordHasher(),
});

const confirmTransferPassword = (confirmPassword) => asyncHandler(async (req, _res, next) => {
  const body = req.validated?.body ?? req.body;
  await confirmPassword.execute({
    partnerId: req.auth?.partnerId,
    password: body?.password,
    action: 'transfer',
  });
  next();
});

/** Authenticated member routes, mounted at `/v1/wallet`. */
export const buildTransferRouter = (deps = {}) => {
  const notifier = buildNotifier(deps);
  const confirmPassword = buildPasswordConfirmation(deps);
  const controller = makeTransferController({
    context: new GetTransferContextUseCase({ partners: deps.partners }),
    lookup: new LookupTransferRecipientUseCase({ partners: deps.partners }),
    create: new CreateTransferUseCase({
      partners: deps.partners,
      transactions: deps.transactions,
      transfers: deps.transfers,
      debitWithdrawable: deps.debitWithdrawable,
      withMoneyTransaction: deps.withMoneyTransaction,
      notifier,
      now: deps.now,
    }),
    get: new GetTransferUseCase({ transfers: deps.transfers }),
    reverse: new ReverseTransferUseCase(),
  });

  const router = express.Router();
  router.use(deps.auth ?? requireAuth);

  const lookupLimit = rateLimit({ name: 'wallet-transfer-lookup', windowMs: 60_000, max: 30, key: userKey });
  const contextLimit = rateLimit({ name: 'wallet-transfer-context', windowMs: 60_000, max: 120, key: userKey });
  const transferLimit = rateLimit({ name: 'wallet-transfer-send', windowMs: 15 * 60_000, max: 10, key: userKey });
  const transferMongoLimit = mongoRateLimit({ name: 'wallet-transfer-send', windowMs: 60 * 60_000, max: 20, key: userKey });

  router.get('/transfer/context', contextLimit, controller.context);
  router.get('/transfer/recipients', lookupLimit, validate({ query: RecipientQuery }), controller.lookup);
  router.post(
    '/transfers',
    transferLimit,
    transferMongoLimit,
    validate({ body: TransferSchema }),
    confirmTransferPassword(confirmPassword),
    idempotency({ required: true }),
    controller.create,
  );
  router.get('/transfers/:reference', validate({ params: TransferReferenceParam }), controller.get);

  return router;
};

/** Admin support tooling, mounted at `/v1/admin/wallet/transfers`. */
export const buildAdminTransferRouter = (deps = {}) => {
  const notifier = buildNotifier(deps);
  const reverse = new ReverseTransferUseCase({
    partners: deps.partners,
    transactions: deps.transactions,
    transfers: deps.transfers,
    debitWithdrawable: deps.debitWithdrawable,
    withMoneyTransaction: deps.withMoneyTransaction,
    notifier,
    now: deps.now,
  });
  const controller = makeTransferController({ reverse });

  const router = express.Router();
  router.use(deps.auth ?? requireAuth);
  router.use(requireRole('admin'));
  router.post(
    '/:reference/reverse',
    validate({ params: TransferReferenceParam, body: ReverseSchema }),
    controller.reverse,
  );
  return router;
};

export default buildTransferRouter;
