/**
 * GDPR erasure keeps the account row for ledger/audit integrity but turns it
 * into an anonymized tombstone. These rows must never be counted as live
 * people or as suspended accounts in admin dashboards and directories.
 *
 * The marker is stored in `suspendReason`; this constant is the single source
 * of truth for every read filter and count.
 */
export const ERASED_ACCOUNT_REASON = 'Account erased (GDPR)';

/** Mongo filter matching live (non-erased) accounts. */
export const LIVE_ACCOUNT_FILTER = Object.freeze({
  suspendReason: { $ne: ERASED_ACCOUNT_REASON },
});
