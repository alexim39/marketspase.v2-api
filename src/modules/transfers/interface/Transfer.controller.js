import { asyncHandler } from '../../../shared/http/asyncHandler.js';
import { recordAudit } from '../../audit/index.js';
import { logger } from '../../../shared/observability/logger.js';

/** HTTP adapters for wallet-to-wallet transfers. */
export const makeTransferController = ({ context, lookup, create, get, reverse }) => ({
  context: asyncHandler(async (req, res) => {
    const data = await context.execute({ partnerId: req.auth?.partnerId });
    res.set('Cache-Control', 'no-store');
    res.status(200).json({ message: 'Transfer context retrieved', data, success: true });
  }),

  lookup: asyncHandler(async (req, res) => {
    const q = req.validated?.query ?? req.query;
    const data = await lookup.execute({
      partnerId: req.auth?.partnerId,
      query: q?.q,
    });
    res.set('Cache-Control', 'no-store');
    res.status(200).json({
      message: data.match ? 'Recipient found' : 'No exact recipient match',
      data,
      success: true,
    });
  }),

  create: asyncHandler(async (req, res) => {
    const body = req.validated?.body ?? req.body;
    const data = await create.execute({
      senderId: req.auth?.partnerId,
      recipient: body?.recipient,
      amountNgn: body?.amountNgn,
      note: body?.note,
      idempotencyKey: req.get('Idempotency-Key'),
      requestId: req.id ?? null,
      ip: req.ip ?? null,
      userAgent: req.get('User-Agent') ?? null,
    });

    void recordAudit({
      actorId: req.auth?.partnerId,
      action: 'wallet.transfer.send',
      targetType: 'transfer',
      targetId: data.reference,
      detail: {
        recipientId: data.recipient?.id ?? null,
        amountNgn: data.amountNgn,
        senderBalanceBefore: data.senderBalanceAfter === null ? null : Number(data.senderBalanceAfter) + Number(data.amountNgn),
        senderBalanceAfter: data.senderBalanceAfter,
        requestId: req.id ?? null,
      },
    });
    logger.info('money_action', {
      action: 'wallet.transfer.send',
      partnerId: req.auth?.partnerId,
      recipientId: data.recipient?.id ?? null,
      amountNgn: data.amountNgn,
      reference: data.reference,
      balanceAfter: data.senderBalanceAfter,
      requestId: req.id ?? null,
    });

    res.status(201).json({
      message: 'Transfer complete',
      data,
      meta: {
        next_steps: {
          reference: data.reference,
          status: data.status,
          next_action: 'none',
        },
      },
      success: true,
    });
  }),

  get: asyncHandler(async (req, res) => {
    const params = req.validated?.params ?? req.params;
    const data = await get.execute({
      partnerId: req.auth?.partnerId,
      reference: params?.reference,
    });
    res.set('Cache-Control', 'no-store');
    res.status(200).json({ message: 'Transfer retrieved', data, success: true });
  }),

  reverse: asyncHandler(async (req, res) => {
    const params = req.validated?.params ?? req.params;
    const body = req.validated?.body ?? req.body;
    const data = await reverse.execute({
      adminId: req.auth?.partnerId,
      reference: params?.reference,
      reason: body?.reason,
    });
    void recordAudit({
      actorId: req.auth?.partnerId,
      action: 'wallet.transfer.reverse',
      targetType: 'transfer',
      targetId: data.reference,
      detail: {
        reason: body?.reason,
        senderId: data.sender?.id ?? null,
        recipientId: data.recipient?.id ?? null,
        amountNgn: data.amountNgn,
        requestId: req.id ?? null,
      },
    });
    logger.warn('money_action', {
      action: 'wallet.transfer.reverse',
      adminId: req.auth?.partnerId,
      reference: data.reference,
      amountNgn: data.amountNgn,
      reason: body?.reason,
      requestId: req.id ?? null,
    });
    res.status(200).json({ message: 'Transfer reversed', data, success: true });
  }),
});
