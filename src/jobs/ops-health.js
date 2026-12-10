/**
 * Pure evaluation for the operations alert check.
 *
 * `scripts/ops-check.mjs` gathers a snapshot (health endpoint, outbox rows,
 * job ledger, leases) and this module decides whether a human should be
 * paged. Keeping the rules pure makes every threshold testable without a
 * database or a live API.
 */

const DEFAULTS = Object.freeze({
  outboxPendingWarn: 100,
  outboxPendingCrit: 500,
  outboxOldestMinWarn: 15,
  outboxOldestMinCrit: 60,
  outboxFailedWarn: 1,
  outboxFailedCrit: 10,
  outboxStuckWarn: 1,
  outboxStuckCrit: 10,
  jobStaleWarn: 1,
  jobStaleCrit: 3,
  jobFailingWarn: 1,
  jobFailingCrit: 3,
  lockExpiredWarn: 1,
  lockExpiredCrit: 10,
  lockStuckMin: 30,
  slowQueryRecentWarn: 5,
  slowQueryRecentCrit: 25,
  productEscrowHeldWarn: 50,
  productEscrowHeldCrit: 250,
  escrowMissingReleaseWarn: 1,
  escrowMissingReleaseCrit: 5,
  escrowMissingAmountWarn: 1,
  escrowMissingAmountCrit: 5,
  escrowOverdueWarn: 1,
  escrowOverdueCrit: 5,
  invalidEscrowLedgerWarn: 1,
  invalidEscrowLedgerCrit: 5,
  escrowReleaseFailuresWarn: 1,
  escrowReleaseFailuresCrit: 3,
  stockOverhangWarn: 1,
  stockOverhangCrit: 10,
  invalidListingWarn: 1,
  invalidListingCrit: 10,
  suspendedSupplierLiveWarn: 1,
  suspendedSupplierLiveCrit: 5,
  missingProductRefWarn: 1,
  missingProductRefCrit: 5,
  zeroMarginWarn: 1,
  zeroMarginCrit: 5,
  splitPartialWarn: 1,
  splitPartialCrit: 3,
});

const int = (value, fallback) => {
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : fallback;
};

/** Thresholds are environment-tunable; invalid values fall back quietly. */
export const opsThresholds = (env = process.env) => ({
  outboxPendingWarn: int(env.OPS_OUTBOX_PENDING_WARN, DEFAULTS.outboxPendingWarn),
  outboxPendingCrit: int(env.OPS_OUTBOX_PENDING_CRIT, DEFAULTS.outboxPendingCrit),
  outboxOldestMinWarn: int(env.OPS_OUTBOX_OLDEST_MIN_WARN, DEFAULTS.outboxOldestMinWarn),
  outboxOldestMinCrit: int(env.OPS_OUTBOX_OLDEST_MIN_CRIT, DEFAULTS.outboxOldestMinCrit),
  outboxFailedWarn: int(env.OPS_OUTBOX_FAILED_WARN, DEFAULTS.outboxFailedWarn),
  outboxFailedCrit: int(env.OPS_OUTBOX_FAILED_CRIT, DEFAULTS.outboxFailedCrit),
  outboxStuckWarn: int(env.OPS_OUTBOX_STUCK_WARN, DEFAULTS.outboxStuckWarn),
  outboxStuckCrit: int(env.OPS_OUTBOX_STUCK_CRIT, DEFAULTS.outboxStuckCrit),
  jobStaleWarn: int(env.OPS_JOB_STALE_WARN, DEFAULTS.jobStaleWarn),
  jobStaleCrit: int(env.OPS_JOB_STALE_CRIT, DEFAULTS.jobStaleCrit),
  jobFailingWarn: int(env.OPS_JOB_FAILING_WARN, DEFAULTS.jobFailingWarn),
  jobFailingCrit: int(env.OPS_JOB_FAILING_CRIT, DEFAULTS.jobFailingCrit),
  lockExpiredWarn: int(env.OPS_LOCK_EXPIRED_WARN, DEFAULTS.lockExpiredWarn),
  lockExpiredCrit: int(env.OPS_LOCK_EXPIRED_CRIT, DEFAULTS.lockExpiredCrit),
  lockStuckMin: int(env.OPS_LOCK_STUCK_MIN, DEFAULTS.lockStuckMin),
  slowQueryRecentWarn: int(env.OPS_SLOW_QUERY_RECENT_WARN, DEFAULTS.slowQueryRecentWarn),
  slowQueryRecentCrit: int(env.OPS_SLOW_QUERY_RECENT_CRIT, DEFAULTS.slowQueryRecentCrit),
  productEscrowHeldWarn: int(env.OPS_PRODUCT_ESCROW_HELD_WARN, DEFAULTS.productEscrowHeldWarn),
  productEscrowHeldCrit: int(env.OPS_PRODUCT_ESCROW_HELD_CRIT, DEFAULTS.productEscrowHeldCrit),
  escrowMissingReleaseWarn: int(env.OPS_ESCROW_MISSING_RELEASE_WARN, DEFAULTS.escrowMissingReleaseWarn),
  escrowMissingReleaseCrit: int(env.OPS_ESCROW_MISSING_RELEASE_CRIT, DEFAULTS.escrowMissingReleaseCrit),
  escrowMissingAmountWarn: int(env.OPS_ESCROW_MISSING_AMOUNT_WARN, DEFAULTS.escrowMissingAmountWarn),
  escrowMissingAmountCrit: int(env.OPS_ESCROW_MISSING_AMOUNT_CRIT, DEFAULTS.escrowMissingAmountCrit),
  escrowOverdueWarn: int(env.OPS_ESCROW_OVERDUE_WARN, DEFAULTS.escrowOverdueWarn),
  escrowOverdueCrit: int(env.OPS_ESCROW_OVERDUE_CRIT, DEFAULTS.escrowOverdueCrit),
  invalidEscrowLedgerWarn: int(env.OPS_INVALID_ESCROW_LEDGER_WARN, DEFAULTS.invalidEscrowLedgerWarn),
  invalidEscrowLedgerCrit: int(env.OPS_INVALID_ESCROW_LEDGER_CRIT, DEFAULTS.invalidEscrowLedgerCrit),
  escrowReleaseFailuresWarn: int(env.OPS_ESCROW_RELEASE_FAILURES_WARN, DEFAULTS.escrowReleaseFailuresWarn),
  escrowReleaseFailuresCrit: int(env.OPS_ESCROW_RELEASE_FAILURES_CRIT, DEFAULTS.escrowReleaseFailuresCrit),
  stockOverhangWarn: int(env.OPS_STOCK_OVERHANG_WARN, DEFAULTS.stockOverhangWarn),
  stockOverhangCrit: int(env.OPS_STOCK_OVERHANG_CRIT, DEFAULTS.stockOverhangCrit),
  invalidListingWarn: int(env.OPS_INVALID_LISTING_WARN, DEFAULTS.invalidListingWarn),
  invalidListingCrit: int(env.OPS_INVALID_LISTING_CRIT, DEFAULTS.invalidListingCrit),
  suspendedSupplierLiveWarn: int(env.OPS_SUSPENDED_SUPPLIER_LIVE_WARN, DEFAULTS.suspendedSupplierLiveWarn),
  suspendedSupplierLiveCrit: int(env.OPS_SUSPENDED_SUPPLIER_LIVE_CRIT, DEFAULTS.suspendedSupplierLiveCrit),
  missingProductRefWarn: int(env.OPS_MISSING_PRODUCT_REF_WARN, DEFAULTS.missingProductRefWarn),
  missingProductRefCrit: int(env.OPS_MISSING_PRODUCT_REF_CRIT, DEFAULTS.missingProductRefCrit),
  zeroMarginWarn: int(env.OPS_ZERO_MARGIN_WARN, DEFAULTS.zeroMarginWarn),
  zeroMarginCrit: int(env.OPS_ZERO_MARGIN_CRIT, DEFAULTS.zeroMarginCrit),
  splitPartialWarn: int(env.OPS_SPLIT_CHECKOUT_PARTIAL_WARN, DEFAULTS.splitPartialWarn),
  splitPartialCrit: int(env.OPS_SPLIT_CHECKOUT_PARTIAL_CRIT, DEFAULTS.splitPartialCrit),
});

const severityRank = { warn: 1, critical: 2 };

const alert = (severity, code, message, value, threshold) => ({
  severity,
  code,
  message,
  value,
  threshold,
});

const thresholdAlert = ({ value, warn, crit, code, label, unit = '' }) => {
  if (value >= crit) {
    return alert('critical', code, `${label}: ${value}${unit} (critical at ${crit}${unit})`, value, crit);
  }
  if (value >= warn) {
    return alert('warn', code, `${label}: ${value}${unit} (warn at ${warn}${unit})`, value, warn);
  }
  return null;
};

/**
 * @param {{
 *   now?: Date,
 *   thresholds?: object,
 *   outbox?: object,
 *   jobs?: Array<object>,
 *   locks?: object,
 *   health?: object,
 * }} input
 */
export const evaluateOpsHealth = ({
  now = new Date(),
  thresholds = opsThresholds(),
  outbox = {},
  jobs = [],
  locks = {},
  health = {},
  commerce = {},
} = {}) => {
  const alerts = [];
  const add = (entry) => { if (entry) alerts.push(entry); };

  const outboxPending = int(outbox.pending, 0);
  const outboxOldest = int(outbox.oldestPendingMin, 0);
  const outboxFailed = int(outbox.failedRecent, 0);
  const outboxStuck = int(outbox.stuckProcessing, 0);

  add(thresholdAlert({
    value: outboxPending,
    warn: thresholds.outboxPendingWarn,
    crit: thresholds.outboxPendingCrit,
    code: 'OUTBOX_BACKLOG',
    label: 'Outbox pending rows',
  }));
  if (outboxPending > 0) {
    add(thresholdAlert({
      value: outboxOldest,
      warn: thresholds.outboxOldestMinWarn,
      crit: thresholds.outboxOldestMinCrit,
      code: 'OUTBOX_OLDEST',
      label: 'Oldest pending outbox row',
      unit: ' min',
    }));
  }
  add(thresholdAlert({
    value: outboxFailed,
    warn: thresholds.outboxFailedWarn,
    crit: thresholds.outboxFailedCrit,
    code: 'OUTBOX_FAILED',
    label: 'Outbox rows failed in the last 24h',
  }));
  add(thresholdAlert({
    value: outboxStuck,
    warn: thresholds.outboxStuckWarn,
    crit: thresholds.outboxStuckCrit,
    code: 'OUTBOX_STUCK',
    label: 'Outbox rows stuck in processing',
  }));

  const staleJobs = jobs.filter((job) => job.stale && !job.neverRan);
  const neverRan = jobs.filter((job) => job.neverRan);
  const failingJobs = jobs.filter((job) => job.lastOk === false && !job.neverRan);

  add(thresholdAlert({
    value: staleJobs.length,
    warn: thresholds.jobStaleWarn,
    crit: thresholds.jobStaleCrit,
    code: 'JOBS_STALE',
    label: 'Scheduled jobs without a recent success',
  }));
  add(thresholdAlert({
    value: failingJobs.length,
    warn: thresholds.jobFailingWarn,
    crit: thresholds.jobFailingCrit,
    code: 'JOBS_FAILING',
    label: 'Scheduled jobs whose last run failed',
  }));
  if (neverRan.length > 0) {
    alerts.push(alert(
      'warn',
      'JOBS_NEVER_RAN',
      `${neverRan.length} job(s) have no run record yet: ${neverRan.slice(0, 5).map((j) => j.job).join(', ')}`,
      neverRan.length,
      1,
    ));
  }

  const expiredLocks = int(locks.expired, 0);
  const oldestExpiredMin = int(locks.oldestExpiredMin, 0);
  add(thresholdAlert({
    value: expiredLocks,
    warn: thresholds.lockExpiredWarn,
    crit: thresholds.lockExpiredCrit,
    code: 'JOB_LOCK_EXPIRED',
    label: 'Expired job leases waiting for cleanup',
  }));
  if (expiredLocks > 0 && oldestExpiredMin >= thresholds.lockStuckMin) {
    alerts.push(alert(
      'critical',
      'JOB_LOCK_STUCK',
      `The oldest expired lease is ${oldestExpiredMin} min past expiry; scheduled work may be stalled`,
      oldestExpiredMin,
      thresholds.lockStuckMin,
    ));
  }

  const productEscrowHeld = int(commerce?.productEscrow?.held, 0);
  const productEscrowMissing = int(commerce?.productEscrow?.heldMissingReleaseAt, 0);
  const escrowMissingAmount = int(commerce?.productEscrow?.heldMissingAmount, 0);
  const productEscrowOverdue = int(commerce?.productEscrow?.heldOverdue, 0);
  const storeEscrowMissing = int(commerce?.storeEscrow?.deliveredHeldMissingReleaseAt, 0);
  const storeEscrowOverdue = int(commerce?.storeEscrow?.deliveredHeldOverdue, 0);
  const escrowMissingRelease = productEscrowMissing + storeEscrowMissing;
  const escrowOverdue = productEscrowOverdue + storeEscrowOverdue;
  const invalidLedgerTypes = int(commerce?.ledger?.invalidTypes, 0);
  const stockOverhang = int(commerce?.listings?.stockOverhangProducts, 0);
  const invalidPublishedListings = int(commerce?.listings?.invalidPublishedListings, 0);
  const suspendedSupplierProducts = int(commerce?.suppliers?.suspendedWithLiveProducts, 0);
  const missingProductRefs = int(commerce?.orders?.missingStoreOrderProductRefs, 0)
    + int(commerce?.orders?.missingProductOrderProductRefs, 0)
    + int(commerce?.orders?.missingStoreListingProductRefs, 0);
  const zeroMarginOrders = int(commerce?.orders?.zeroMarginStoreOrders, 0);
  const splitCheckoutPartialFailures = int(commerce?.orders?.splitCheckoutPartialFailures24h, 0);
  const escrowJobs = jobs.filter((job) => (
    job?.job === 'product-escrow-release' || job?.job === 'store-escrow-release'
  ));
  const escrowReleaseFailures = escrowJobs.reduce(
    (total, job) => total + int(job?.lastSummary?.failed, 0),
    0,
  );

  add(thresholdAlert({
    value: productEscrowHeld,
    warn: thresholds.productEscrowHeldWarn,
    crit: thresholds.productEscrowHeldCrit,
    code: 'PRODUCT_ESCROW_HELD',
    label: 'Partner product supplier escrows held',
  }));
  add(thresholdAlert({
    value: escrowMissingRelease,
    warn: thresholds.escrowMissingReleaseWarn,
    crit: thresholds.escrowMissingReleaseCrit,
    code: 'ESCROW_MISSING_RELEASE',
    label: 'Held escrows with no scheduled release date',
  }));
  add(thresholdAlert({
    value: escrowMissingAmount,
    warn: thresholds.escrowMissingAmountWarn,
    crit: thresholds.escrowMissingAmountCrit,
    code: 'ESCROW_MISSING_AMOUNT',
    label: 'Held supplier escrows with no payout amount',
  }));
  add(thresholdAlert({
    value: escrowOverdue,
    warn: thresholds.escrowOverdueWarn,
    crit: thresholds.escrowOverdueCrit,
    code: 'ESCROW_OVERDUE',
    label: 'Escrows past their release date still held',
  }));
  add(thresholdAlert({
    value: invalidLedgerTypes,
    warn: thresholds.invalidEscrowLedgerWarn,
    crit: thresholds.invalidEscrowLedgerCrit,
    code: 'INVALID_ESCROW_LEDGER',
    label: 'Store escrow ledger rows with invalid types',
  }));
  add(thresholdAlert({
    value: escrowReleaseFailures,
    warn: thresholds.escrowReleaseFailuresWarn,
    crit: thresholds.escrowReleaseFailuresCrit,
    code: 'ESCROW_RELEASE_FAILURES',
    label: 'Escrow release failures in the last job run',
  }));
  add(thresholdAlert({
    value: stockOverhang,
    warn: thresholds.stockOverhangWarn,
    crit: thresholds.stockOverhangCrit,
    code: 'STOCK_OVERHANG',
    label: 'Products whose listed store stock exceeds supplier stock',
  }));
  add(thresholdAlert({
    value: invalidPublishedListings,
    warn: thresholds.invalidListingWarn,
    crit: thresholds.invalidListingCrit,
    code: 'INVALID_PUBLISHED_LISTINGS',
    label: 'Published listings whose catalog product is not sellable',
  }));
  add(thresholdAlert({
    value: suspendedSupplierProducts,
    warn: thresholds.suspendedSupplierLiveWarn,
    crit: thresholds.suspendedSupplierLiveCrit,
    code: 'SUSPENDED_SUPPLIER_PRODUCTS',
    label: 'Live partner products with suspended or unverified suppliers',
  }));
  add(thresholdAlert({
    value: missingProductRefs,
    warn: thresholds.missingProductRefWarn,
    crit: thresholds.missingProductRefCrit,
    code: 'MISSING_PRODUCT_REFS',
    label: 'Order or listing rows pointing at missing products',
  }));
  add(thresholdAlert({
    value: zeroMarginOrders,
    warn: thresholds.zeroMarginWarn,
    crit: thresholds.zeroMarginCrit,
    code: 'ZERO_MARGIN_ORDERS',
    label: 'Paid store orders with zero reseller margin',
  }));
  add(thresholdAlert({
    value: splitCheckoutPartialFailures,
    warn: thresholds.splitPartialWarn,
    crit: thresholds.splitPartialCrit,
    code: 'SPLIT_CHECKOUT_PARTIAL_FAILURES',
    label: 'Multi-supplier checkouts that failed after placing an earlier order (24h)',
  }));

  const providers = Array.isArray(health?.checks?.providers) ? health.checks.providers : [];
  for (const provider of providers) {
    if (provider?.state !== 'open') continue;
    const money = String(provider.name ?? '') === 'paystack';
    alerts.push(alert(
      money ? 'critical' : 'warn',
      money ? 'PAYSTACK_BREAKER_OPEN' : 'PROVIDER_BREAKER_OPEN',
      `${provider.name ?? 'provider'} circuit is open (retry in ${provider.retryAfter ?? '?'}s)`,
      provider.retryAfter ?? null,
      null,
    ));
  }

  if (health?.reachable === false) {
    alerts.push(alert(
      'critical',
      'HEALTH_UNREACHABLE',
      `Health endpoint unreachable: ${health.error ?? 'unknown error'}`,
      null,
      null,
    ));
  } else if (health?.status && health.status !== 'ok') {
    const dbDown = health?.checks?.database?.status === 'down';
    alerts.push(alert(
      'critical',
      dbDown ? 'DB_DOWN' : 'HEALTH_DEGRADED',
      dbDown
        ? `Database check is down${health?.checks?.database?.reason ? ` (${health.checks.database.reason})` : ''}`
        : `Health status is ${health.status}`,
      health.status,
      'ok',
    ));
  }

  const slowQueries = health?.checks?.slowQueries ?? null;
  if (slowQueries) {
    add(thresholdAlert({
      value: int(slowQueries.recent, 0),
      warn: thresholds.slowQueryRecentWarn,
      crit: thresholds.slowQueryRecentCrit,
      code: 'SLOW_QUERIES',
      label: `Slow queries in the last ${slowQueries.windowMinutes ?? 15} min`,
    }));
  }

  alerts.sort((a, b) => (severityRank[b.severity] ?? 0) - (severityRank[a.severity] ?? 0));
  const status = alerts.some((entry) => entry.severity === 'critical')
    ? 'critical'
    : alerts.length > 0 ? 'warn' : 'ok';

  return {
    status,
    generatedAt: new Date(now).toISOString(),
    alerts,
    metrics: {
      outbox: {
        pending: outboxPending,
        oldestPendingMin: outboxOldest,
        failedRecent: outboxFailed,
        failedTotal: int(outbox.failedTotal, 0),
        stuckProcessing: outboxStuck,
        processing: int(outbox.processing, 0),
      },
      jobs: {
        total: jobs.length,
        stale: staleJobs.map((job) => job.job),
        failing: failingJobs.map((job) => job.job),
        neverRan: neverRan.map((job) => job.job),
      },
      locks: {
        active: int(locks.active, 0),
        expired: expiredLocks,
        oldestExpiredMin,
      },
      health: {
        reachable: health?.reachable !== false,
        status: health?.status ?? 'unknown',
        database: health?.checks?.database?.status ?? 'unknown',
        openProviders: providers.filter((p) => p?.state === 'open').map((p) => p.name),
      },
      commerce: {
        productEscrowHeld,
        escrowMissingRelease,
        escrowMissingAmount,
        escrowOverdue,
        invalidLedgerTypes,
        escrowReleaseFailures,
        stockOverhang,
        invalidPublishedListings,
        suspendedSupplierProducts,
        missingProductRefs,
        zeroMarginOrders,
        splitCheckoutPartialFailures,
        legacyMissingFeePolicy: int(commerce?.orders?.legacyMissingFeePolicy, 0),
        pausedListings: int(commerce?.listings?.paused, 0),
        publishedZeroStockListings: int(commerce?.listings?.publishedZeroStock, 0),
        invalidLedgerTypes: int(commerce?.ledger?.invalidTypes, 0),
      },
      slowQueries,
    },
  };
};

export default evaluateOpsHealth;
