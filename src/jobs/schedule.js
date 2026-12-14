import cron from 'node-cron';
import { logger } from '../shared/observability/logger.js';
import { BuildTeamSnapshotsUseCase } from '../modules/analytics/application/BuildSnapshots.usecase.js';
import { MongoNetworkRepository } from '../modules/network/infrastructure/Network.mongo.repository.js';
import { MongoOrderReader } from '../modules/billing/infrastructure/Billing.mongo.repository.js';
import { MongoProspectRepository } from '../modules/crm/infrastructure/Prospect.mongo.repository.js';
import { MongoTeamSnapshotStore } from '../modules/analytics/infrastructure/TeamSnapshots.mongo.repository.js';
// Local bindings for the scheduled callbacks — re-exports below do NOT
// create module-scope names (that was the weekly-review/outreach cron crash).
import { runBirthdayJob } from './birthday.js';
import { runDailyBriefJob } from './daily-brief.js';
import { runWeeklyReviewJob } from './weekly-review.js';
import { runDigestJob } from './digest.js';
import { runDormantNudgeJob } from './dormant-nudge.js';
import { runBroadcastDueJob } from './broadcast-due.js';
import { runGrowthAllocationDueJob } from './growth-allocation-due.js';
import { JobRunModel, withJobHealth } from './job-health.js';
import { runErasureDueJob } from './erasure-due.js';
import { runEventRsvpDueJob } from './event-rsvp-due.js';
import { runMentorBonusDueJob } from './mentor-bonus-due.js';
import { runMentorHandoffRemindersJob } from './mentor-handoff-reminders.js';
import { runCompensationReconcileJob } from './compensation-reconcile.js';
import { runPayoutReconcileJob } from './payout-reconcile.js';
import { runDepositReconcileJob } from './deposit-reconcile.js';
import { runStoreOrderExpiryJob, runStoreEscrowReleaseJob, runStoreAutoDeliverJob } from './store-orders.js';
import { runCheckoutRecoveryJob, runReviewRequestJob, runLowStockJob } from './store-retention.js';
import { runProductEscrowReleaseJob } from './product-orders.js';
import { runOutboxDueJob } from './outbox-delivery.js';
import { runSmsCampaignDueJob } from '../modules/sms/application/Sms.worker.js';
import { runRankGroupSyncJob } from './rank-group-sync.js';
import { runProgressionDemotionJob } from './progression-demotion.js';
import { runWeeklyVideoDueJob } from './weekly-video-due.js';
import { runWeeklyVideoReminderJob } from './weekly-video-reminder.js';
import { withDistributedLock } from '../shared/jobs/DistributedLock.js';

/**
 * Background jobs — the single scheduling mechanism (the legacy birthday
 * side-effect import is retired; everything registers here).
 * - nightly team snapshots (02:00): materialize 30-day metrics per leader.
 * - daily priorities brief (06:30 server-local): ≤3 + 1 momentum per partner.
 * - weekly review request (Monday 07:00 server-local): one keyed prompt.
 * - birthday greetings (08:00): $expr-matched celebrants only.
 * - email digests (19:00 server-local): daily cadence + weekly on Mondays.
 * - dormant nudge (09:00 server-local): one-time "we miss you" mail.
 * - scheduled broadcasts (every minute): fire due multi-channel campaigns.
 * - event RSVP reminders (every 15 minutes): T-24h + T-1h SMS/push/in-app for going/interested RSVPs.
 * - self-erasure sweep (daily 03:30 server-local): 48h reminders + due executions.
 * Jobs never throw into the scheduler — failures are logged, not fatal.
 * `runSnapshotJob` / `runBirthdayJob` / `runDailyBriefJob` /
 * `runWeeklyReviewJob` / `runDigestJob` / `runDormantNudgeJob` /
 * `runBroadcastDueJob` are
 * exported for tests and triggers.
 */
export const buildSnapshotJob = (deps = {}) => new BuildTeamSnapshotsUseCase({
  network: deps.network ?? new MongoNetworkRepository(),
  orders: deps.orders ?? new MongoOrderReader(),
  prospects: deps.prospects ?? new MongoProspectRepository(),
  snapshots: deps.snapshots ?? new MongoTeamSnapshotStore(),
});

export async function runSnapshotJob(deps = {}) {
  const started = Date.now();
  try {
    const result = await buildSnapshotJob(deps).execute({});
    console.log(`[jobs] snapshots: ${result.done}/${result.leaders} leaders in ${Date.now() - started}ms (${result.failed.length} failed)`);
    return result;
  } catch (error) {
    console.error('[jobs] snapshots crashed:', error?.message ?? error);
    return { leaders: 0, done: 0, failed: [{ error: error?.message ?? String(error) }] };
  }
}

/**
 * Cron-safe runner: one rejected job logs and returns a result instead of
 * becoming an unhandled rejection that takes down the API.
 */
export const scheduledRun = (
  name,
  fn,
  ttlMs = 10 * 60 * 1000,
  { lock = withDistributedLock } = {},
) => () => lock(name, fn, { ttlMs }).catch((error) => {
  logger.error('scheduled_job_failed', {
    job: name,
    error: error?.message ?? String(error),
    stack: error?.stack,
  });
  return { failed: true, job: name };
});

export function scheduleJobs() {
  const run = (name, fn, ttlMs = 10 * 60 * 1000) => scheduledRun(name, fn, ttlMs);

  cron.schedule('0 2 * * *', run('team-snapshots', () => runSnapshotJob(), 30 * 60 * 1000));
  cron.schedule('30 6 * * *', run('daily-brief', () => runDailyBriefJob()));
  cron.schedule('0 7 * * 1', run('weekly-review', () => runWeeklyReviewJob()));
  cron.schedule('0 8 * * *', run('birthdays', () => runBirthdayJob()));
  cron.schedule('0 9 * * *', run('dormant-nudge', () => runDormantNudgeJob()));
  cron.schedule('0 19 * * *', run('digests', () => runDigestJob()));
  cron.schedule('* * * * *', run('broadcast-due', () => runBroadcastDueJob()));
  cron.schedule('* * * * *', run('sms-campaign-due', () => withJobHealth(JobRunModel, 'sms-campaign-due', () => runSmsCampaignDueJob())));
  cron.schedule('*/15 * * * *', run('growth-campaign-allocation', () => withJobHealth(JobRunModel, 'growth-campaign-allocation', () => runGrowthAllocationDueJob())));
  cron.schedule('*/15 * * * *', run('event-rsvp-reminders', () => runEventRsvpDueJob()));
  cron.schedule('30 3 * * *', run('erasure-due', () => runErasureDueJob()));
  cron.schedule('15 * * * *', run('mentor-bonus', () => withJobHealth(JobRunModel, 'mentor-bonus', () => runMentorBonusDueJob())));
  cron.schedule('25 * * * *', run('mentor-handoff-reminders', () => withJobHealth(JobRunModel, 'mentor-handoff-reminders', () => runMentorHandoffRemindersJob())));
  cron.schedule('45 * * * *', run('compensation-reconcile', () => withJobHealth(JobRunModel, 'compensation-reconcile', () => runCompensationReconcileJob())));
  cron.schedule('*/10 * * * *', run('payout-reconcile', () => withJobHealth(JobRunModel, 'payout-reconcile', () => runPayoutReconcileJob())));
  cron.schedule('*/10 * * * *', run('deposit-reconcile', () => withJobHealth(JobRunModel, 'deposit-reconcile', () => runDepositReconcileJob())));
  cron.schedule('*/5 * * * *', run('store-order-expiry', () => withJobHealth(JobRunModel, 'store-order-expiry', () => runStoreOrderExpiryJob())));
  cron.schedule('*/15 * * * *', run('store-escrow-release', () => withJobHealth(JobRunModel, 'store-escrow-release', () => runStoreEscrowReleaseJob())));
  cron.schedule('*/30 * * * *', run('store-auto-deliver', () => withJobHealth(JobRunModel, 'store-auto-deliver', () => runStoreAutoDeliverJob())));
  cron.schedule('*/15 * * * *', run('store-checkout-recovery', () => withJobHealth(JobRunModel, 'store-checkout-recovery', () => runCheckoutRecoveryJob())));
  cron.schedule('0 10 * * *', run('store-review-requests', () => withJobHealth(JobRunModel, 'store-review-requests', () => runReviewRequestJob())));
  cron.schedule('10 8 * * *', run('store-low-stock', () => withJobHealth(JobRunModel, 'store-low-stock', () => runLowStockJob())));
  cron.schedule('*/15 * * * *', run('product-escrow-release', () => withJobHealth(JobRunModel, 'product-escrow-release', () => runProductEscrowReleaseJob())));
  cron.schedule('*/20 * * * * *', run('outbox-delivery', () => withJobHealth(JobRunModel, 'outbox-delivery', () => runOutboxDueJob()), 2 * 60 * 1000));
  cron.schedule('45 2 * * *', run('rank-group-sync', () => withJobHealth(JobRunModel, 'rank-group-sync', () => runRankGroupSyncJob()), 30 * 60 * 1000));
  cron.schedule('15 4 1 * *', run('progression-demotion', () => withJobHealth(JobRunModel, 'progression-demotion', () => runProgressionDemotionJob()), 30 * 60 * 1000));
  cron.schedule('*/5 * * * *', run('weekly-video-due', () => withJobHealth(JobRunModel, 'weekly-video-due', () => runWeeklyVideoDueJob()), 10 * 60 * 1000));
  cron.schedule('10 * * * *', run('weekly-video-reminder', () => withJobHealth(JobRunModel, 'weekly-video-reminder', () => runWeeklyVideoReminderJob()), 30 * 60 * 1000));
  console.log('[jobs] scheduled with distributed leases: nightly team snapshots at 02:00, daily brief at 06:30, weekly review Mondays at 07:00, birthdays at 08:00, low-stock alerts at 08:10, dormant nudge at 09:00, digests at 19:00, review requests at 10:00, checkout recovery every 15 minutes, broadcasts due every minute, SMS campaigns due every minute, growth campaign pending auto-activation and partner allocation every 15 minutes, self-erasure sweep at 03:30, rank group reconciliation at 02:45, mentor bonus hourly at :15, mentor handoff reminders hourly at :25, compensation reconcile hourly at :45, payout reconcile every 10 minutes, deposit reconcile every 10 minutes, store order expiry every 5 minutes, store escrow release every 15 minutes, product supplier escrow release every 15 minutes, weekly video due every 5 minutes, weekly video reminders hourly at :10, outbox delivery every 20 seconds');
}

export { runBirthdayJob } from './birthday.js';
export { runDailyBriefJob } from './daily-brief.js';
export { runWeeklyReviewJob } from './weekly-review.js';
export { runDigestJob } from './digest.js';
export { runDormantNudgeJob } from './dormant-nudge.js';
export { runBroadcastDueJob } from './broadcast-due.js';
export { runGrowthAllocationDueJob } from './growth-allocation-due.js';
export { runCheckoutRecoveryJob, runReviewRequestJob, runLowStockJob } from './store-retention.js';
export { runEventRsvpDueJob } from './event-rsvp-due.js';
export { runErasureDueJob } from './erasure-due.js';
export { runMentorBonusDueJob } from './mentor-bonus-due.js';
export { runMentorHandoffRemindersJob } from './mentor-handoff-reminders.js';
export { runCompensationReconcileJob } from './compensation-reconcile.js';
export { runPayoutReconcileJob } from './payout-reconcile.js';
export { runDepositReconcileJob } from './deposit-reconcile.js';
export { runStoreOrderExpiryJob, runStoreEscrowReleaseJob, runStoreAutoDeliverJob } from './store-orders.js';
export { runProductEscrowReleaseJob } from './product-orders.js';
export { runOutboxDueJob } from './outbox-delivery.js';
export { runSmsCampaignDueJob } from '../modules/sms/application/Sms.worker.js';
export { runProgressionDemotionJob } from './progression-demotion.js';
export { runWeeklyVideoDueJob } from './weekly-video-due.js';
export { runWeeklyVideoReminderJob } from './weekly-video-reminder.js';
