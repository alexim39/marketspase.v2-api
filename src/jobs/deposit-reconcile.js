import { DepositIntentModel } from '../modules/billing/infrastructure/Deposit.mongo.model.js';
import { PaystackClient } from '../modules/billing/infrastructure/PaystackClient.js';
import { OpayClient, resolveOpayConfig } from '../modules/billing/infrastructure/OpayClient.js';
import { creditPaystackIntent } from '../modules/billing/application/PaystackDeposit.usecases.js';
import { notifyDepositCredit } from '../modules/billing/application/Deposit.notifier.js';

const PAYSTACK_TERMINAL_FAILURE = new Set(['failed', 'reversed']);
const OPAY_TERMINAL_FAILURE = new Set(['FAIL', 'CLOSE', 'FAILED', 'CANCELLED', 'CANCELED', 'REVERSED']);

// Checkout links expire after 30 minutes. Give the webhook and the status
// poll the same window before the safety net looks at a row.
const CHECKOUT_GRACE_MS = 30 * 60 * 1000;
// A `created` row is a crash artifact (init never reached the provider). A
// full hour of grace leaves room for a slow initialize without stranding it.
const CREATED_GRACE_MS = 60 * 60 * 1000;
// Paystack labels an expired bank transfer `abandoned`, but a transfer sent
// before expiry can still settle afterwards. Keep it open for a full day and
// let the webhook credit a genuine late success.
const ABANDONED_GRACE_MS = 24 * 60 * 60 * 1000;
const BATCH = 50;

/**
 * Close the loop on wallet top-ups whose webhook never arrived and whose
 * owner never returned to the result page.
 *
 * This job never decides a financial outcome. It only mirrors what the
 * provider already decided:
 * - Paystack success -> credit through the same exactly-once claim the
 *   webhook uses (amount and currency re-checked first);
 * - Paystack failed/reversed -> mark the intent failed immediately;
 * - Paystack abandoned -> keep it open for 24 hours because a bank transfer
 *   sent before expiry can settle late; only then close it as failed;
 * - Paystack transaction does not exist -> close a `created` attempt, or a
 *   `pending` attempt only after the 24-hour safety window. `created` rows
 *   are verified too, because initialize can succeed before the local write
 *   fails;
 * - Opay FAIL/CLOSE -> mark the intent failed. Opay successes stay with the
 *   signed callback, which is the only path that credits Opay today;
 * - provider still pending or unreachable -> leave it for the next run.
 *
 * A closed intent is never revived by this job. If the provider later
 * confirms a success for one, the credit helper returns `review` instead of
 * moving money, and the webhook route records a `wallet.deposit.review` audit
 * entry for an admin.
 *
 * Manual deposits and withdrawals are deliberately untouched.
 */
export const runDepositReconcileJob = async (deps = {}) => {
  const paystack = deps.paystack ?? new PaystackClient();
  const opay = deps.opay ?? new OpayClient(resolveOpayConfig());
  const deposits = deps.deposits ?? DepositIntentModel;
  const credit = deps.credit ?? creditPaystackIntent;
  const notifier = deps.notifier ?? notifyDepositCredit('Paystack deposit');
  const now = deps.now ?? new Date();
  const started = Date.now();
  const result = { checked: 0, credited: 0, closed: 0, skipped: 0, failed: 0, review: 0 };

  const activeMethods = [];
  if (paystack.enabled) activeMethods.push('paystack');
  if (opay.enabled) activeMethods.push('opay');
  if (!activeMethods.length) return result;

  const checkoutCutoff = new Date(now.getTime() - CHECKOUT_GRACE_MS);
  const createdCutoff = new Date(now.getTime() - CREATED_GRACE_MS);
  const rows = await deposits.find({
    method: { $in: activeMethods },
    $or: [
      { status: 'pending', createdAt: { $lte: checkoutCutoff } },
      { status: 'created', createdAt: { $lte: createdCutoff } },
    ],
  }).sort({ createdAt: 1 }).limit(BATCH).lean();

  const close = async (row, live) => {
    const update = await deposits.updateOne(
      { _id: row._id, status: row.status },
      {
        $set: {
          status: 'failed',
          ...(live ? { lastCallback: { data: live } } : {}),
        },
      },
    );
    return update?.modifiedCount === 1;
  };

  for (const row of rows) {
    // Opay has no transaction to verify before checkout creation, so a
    // `created` Opay row is always a crash artifact. Paystack `created` rows
    // are verified below: initialize may have succeeded before the local
    // write failed, and money could be sitting on the provider side.
    if (row.method === 'opay' && row.status === 'created') {
      if (await close(row, null)) result.closed += 1;
      else result.skipped += 1;
      continue;
    }

    if (row.method === 'opay') {
      let live;
      try {
        live = await opay.queryStatus(row.reference);
      } catch (error) {
        result.failed += 1;
        console.error(`[jobs] deposit-reconcile ${row.reference}: ${error?.message ?? error}`);
        continue;
      }
      result.checked += 1;
      const liveStatus = String(live?.status ?? '').toUpperCase();
      if (OPAY_TERMINAL_FAILURE.has(liveStatus)) {
        if (await close(row, live)) result.closed += 1;
        else result.skipped += 1;
      } else if (liveStatus === 'SUCCESS') {
        // The signed callback owns Opay crediting; never credit twice here.
        result.skipped += 1;
        console.warn(`[jobs] deposit-reconcile ${row.reference}: Opay confirms success but the callback has not credited it`);
      } else {
        result.skipped += 1;
      }
      continue;
    }

    let live;
    try {
      live = await paystack.verify(row.reference);
    } catch (error) {
      if (error?.response?.status === 404) {
        const expired = now.getTime() - new Date(row.createdAt).getTime() >= ABANDONED_GRACE_MS;
        if ((row.status === 'created' || expired) && await close(row, null)) result.closed += 1;
        else result.skipped += 1;
        continue;
      }
      result.failed += 1;
      console.error(`[jobs] deposit-reconcile ${row.reference}: ${error?.message ?? error}`);
      continue;
    }

    result.checked += 1;
    const liveStatus = String(live?.status ?? '').toLowerCase();

    if (liveStatus === 'success') {
      const amountMatches = Number(live.amount) === Number(row.amountKobo);
      const currencyMatches = String(live.currency ?? 'NGN').toUpperCase() === 'NGN';
      if (!amountMatches || !currencyMatches) {
        result.failed += 1;
        console.error(`[jobs] deposit-reconcile ${row.reference}: amount or currency mismatch`);
        continue;
      }
      const credited = await credit({
        deposits,
        intent: row,
        payload: { event: 'charge.success', data: live },
        notifier,
      });
      if (credited?.status === 'review') {
        result.review += 1;
        console.warn(`[jobs] deposit-reconcile ${row.reference}: provider says success but the intent was already closed`);
      } else if (credited?.deduped) {
        result.skipped += 1;
      } else {
        result.credited += 1;
      }
      continue;
    }

    if (liveStatus === 'abandoned') {
      const expired = now.getTime() - new Date(row.createdAt).getTime() >= ABANDONED_GRACE_MS;
      if (!expired) {
        result.skipped += 1;
        continue;
      }
      if (await close(row, live)) result.closed += 1;
      else result.skipped += 1;
      continue;
    }

    if (PAYSTACK_TERMINAL_FAILURE.has(liveStatus)) {
      if (await close(row, live)) result.closed += 1;
      else result.skipped += 1;
      continue;
    }

    // Still payable on the provider side - a deliberate external wait.
    result.skipped += 1;
  }

  console.log(
    `[jobs] deposit-reconcile: ${result.credited} credited, ${result.closed} closed, `
    + `${result.skipped} left open, ${result.review} need review (${result.failed} failed) `
    + `in ${Date.now() - started}ms`,
  );
  return result;
};
