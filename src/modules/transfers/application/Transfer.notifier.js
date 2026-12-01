import { logger } from '../../../shared/observability/logger.js';

const naira = (value) => `₦${Number(value ?? 0).toLocaleString('en-NG', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})}`;

const escapeHtml = (value) => String(value ?? '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&#39;');

/**
 * Best-effort transfer notifications. Money has already moved; a mail or
 * push failure must never turn a completed transfer into an error.
 */
export class TransferNotifier {
  constructor({ delivery } = {}) {
    this.delivery = delivery;
  }

  async notifyCompleted({ transfer, sender, recipient } = {}) {
    if (!this.delivery || !transfer) return;
    const amount = naira(transfer.amountNgn);
    const senderName = transfer.senderSnapshot?.name || 'a MarketSpase member';
    const recipientName = transfer.recipientSnapshot?.name || 'a MarketSpase member';
    const reference = transfer.reference;
    const note = transfer.note ? ` Note: ${transfer.note}` : '';
    const link = '/dashboard/wallet/history';

    const jobs = [
      this.delivery.deliver({
        recipientId: transfer.recipientId,
        contact: { email: recipient?.email ?? null, phone: recipient?.phone ?? null },
        item: {
          category: 'system',
          priority: 'high',
          title: `You received ${amount}`,
          body: `${senderName} sent you ${amount}. The money is in your wallet and ready to use.${note}`,
          icon: 'account_balance_wallet',
          link,
          key: `transfer:in:${reference}`,
        },
        email: {
          subject: `You received ${amount} on MarketSpase`,
          html: `<p>Hi ${escapeHtml(recipientName)},</p>
            <p><strong>${escapeHtml(senderName)}</strong> sent you <strong>${amount}</strong>.</p>
            <p>The money is available in your wallet and can be withdrawn or used for activation, purchases and other platform services.</p>
            <p>Reference: <strong>${escapeHtml(reference)}</strong>${transfer.note ? `<br>Note: ${escapeHtml(transfer.note)}` : ''}</p>`,
        },
      }),
      this.delivery.deliver({
        recipientId: transfer.senderId,
        contact: { email: sender?.email ?? null, phone: sender?.phone ?? null },
        item: {
          category: 'system',
          priority: 'medium',
          title: `Transfer sent to ${recipientName}`,
          body: `${amount} was sent successfully. Reference ${reference}.${note}`,
          icon: 'send',
          link,
          key: `transfer:out:${reference}`,
        },
      }),
    ];

    const results = await Promise.allSettled(jobs);
    for (const result of results) {
      if (result.status === 'rejected') {
        logger.warn('transfer_notification_failed', {
          reference,
          error: result.reason?.message ?? String(result.reason),
        });
      }
    }
  }

  async notifyReversed({ transfer, sender, recipient } = {}) {
    if (!this.delivery || !transfer) return;
    const amount = naira(transfer.amountNgn);
    const reference = transfer.reference;
    const link = '/dashboard/wallet/history';
    const jobs = [
      this.delivery.deliver({
        recipientId: transfer.senderId,
        contact: { email: sender?.email ?? null, phone: sender?.phone ?? null },
        item: {
          category: 'system',
          priority: 'high',
          title: `Transfer ${reference} was reversed`,
          body: `${amount} was returned to your wallet after a support review.`,
          icon: 'replay',
          link,
          key: `transfer:reverse:out:${reference}`,
        },
      }),
      this.delivery.deliver({
        recipientId: transfer.recipientId,
        contact: { email: recipient?.email ?? null, phone: recipient?.phone ?? null },
        item: {
          category: 'system',
          priority: 'high',
          title: `Transfer ${reference} was reversed`,
          body: `${amount} was returned to the sender after a support review.`,
          icon: 'replay',
          link,
          key: `transfer:reverse:in:${reference}`,
        },
      }),
    ];
    await Promise.allSettled(jobs);
  }
}
