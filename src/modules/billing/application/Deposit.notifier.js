import { NotifyUseCase } from '../../notifications/application/NotificationsCenter.usecases.js';
import { MongoStoredNotificationStore } from '../../notifications/infrastructure/StoredNotifications.mongo.repository.js';

const money = (amountNgn) => `\u20A6${Number(amountNgn ?? 0).toLocaleString()}`;

/**
 * In-app receipt for a confirmed wallet deposit. The notification key is the
 * deposit reference, so the webhook, the status poll and the reconcile job
 * converge on one message even when they race.
 */
export const notifyDepositCredit = (label) => async (partnerId, amountNgn, reference) => {
  await new NotifyUseCase({ stored: new MongoStoredNotificationStore() }).execute({
    recipientId: String(partnerId),
    category: 'system',
    priority: 'high',
    title: `Wallet credited ${money(amountNgn)}`,
    body: `Your ${label} (${reference}) is confirmed.`,
    icon: 'account_balance_wallet',
    link: '/dashboard/wallet/history',
    key: `deposit:${reference}`,
  });
};

export const notifyDepositRejected = async (partnerId, amountNgn, reference, reason) => {
  await new NotifyUseCase({ stored: new MongoStoredNotificationStore() }).execute({
    recipientId: String(partnerId),
    category: 'system',
    priority: 'high',
    title: 'Deposit claim was not confirmed',
    body: `Your ${money(amountNgn)} transfer claim (${reference}) was not confirmed: ${reason}. Contact support if this looks wrong.`,
    icon: 'account_balance_wallet',
    link: '/dashboard/wallet/deposit',
    key: `deposit-reject:${reference}`,
  });
};
