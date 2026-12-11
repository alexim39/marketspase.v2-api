#!/usr/bin/env node
/**
 * Read-only historical audit for the member-access policy.
 *
 * Reports activity that predates the rule "members can use the platform and
 * earn, but cannot withdraw or send outgoing transfers until activation".
 * It never writes to the database.
 *
 * Usage:
 *   npm run audit:members
 *   npm run audit:members -- --json
 *   npm run audit:members -- --fail-on-issues
 */
import 'dotenv/config';
import mongoose from 'mongoose';

const args = process.argv.slice(2);
const hasFlag = (name) => args.includes(name);
const asJson = hasFlag('--json');
const failOnIssues = hasFlag('--fail-on-issues');

const mongoUri = process.env.MONGODB_URI
  || (process.env.MONGODB_USERNAME
    ? `mongodb+srv://${process.env.MONGODB_USERNAME}:${process.env.MONGODB_PASSWORD}@cluster0.ab5nviz.mongodb.net/${process.env.MONGODB_DATABASE}?retryWrites=true&w=majority`
    : '');

const round = (value) => Math.round((Number(value) || 0) * 100) / 100;

const main = async () => {
  if (!mongoUri) throw new Error('MONGODB_URI (or MONGODB_USERNAME) is required');
  await mongoose.connect(mongoUri, {
    serverSelectionTimeoutMS: 15000,
    maxPoolSize: 2,
    autoIndex: false,
  });
  const db = mongoose.connection.db;
  const partners = db.collection('partners');
  const transactions = db.collection('transactions');
  const payoutAccounts = db.collection('saved_payout_accounts');
  const stores = db.collection('stores');
  const storeProducts = db.collection('store_products');
  const campaigns = db.collection('growth_campaigns');
  const queue = db.collection('activation_queue');
  const allocations = db.collection('partner_allocations');
  const growthCommissions = db.collection('growth_commissions');
  const mentorBonuses = db.collection('mentor_bonuses');
  const products = db.collection('products');

  const members = await partners.find({ accountState: 'member' })
    .project({
      username: 1, accountState: 1, kycStatus: 1, balance: 1, bonusBalance: 1,
      commissionRank: 1, suspendedAt: 1, activatedAt: 1,
    })
    .toArray();
  const memberIds = members.map((row) => row._id);
  const byId = new Map(members.map((row) => [String(row._id), row]));
  const label = (id) => byId.get(String(id))?.username ?? String(id);

  if (memberIds.length === 0) {
    const empty = {
      generatedAt: new Date().toISOString(),
      members: { total: 0, kycVerified: 0, withBalance: 0, withBonus: 0, rankedAbovePartner: 0, suspended: 0 },
      historicalWithdrawals: { rows: 0, members: 0, amountNgn: 0, byStatus: [], samples: [] },
      savedPayoutAccounts: { rows: 0, members: 0, samples: [] },
      stores: { rows: 0, samples: [] },
      listings: { rows: 0, supplierListings: 0, samples: [] },
      campaigns: { rows: 0, byStatus: [], samples: [] },
      allocationQueue: { rows: 0, byStatus: [], samples: [] },
      allocations: { rows: 0, byStatus: [], samples: [] },
      growthCommissions: { rows: 0, amount: 0, byStatus: [], samples: [] },
      mentorBonuses: { rows: 0, amount: 0, byStatus: [], samples: [] },
      supplierProducts: { rows: 0, samples: [] },
      issues: [],
    };
    if (asJson) console.log(JSON.stringify(empty, null, 2));
    else console.log('No explicit member accounts found. Nothing to audit.');
    return 0;
  }

  const [
    withdrawalGroups,
    payoutAccountGroups,
    storeGroups,
    listingGroups,
    supplierListingGroups,
    campaignGroups,
    queueGroups,
    allocationGroups,
    commissionGroups,
    mentorGroups,
    supplierProductGroups,
    withdrawalSamples,
  ] = await Promise.all([
    transactions.aggregate([
      { $match: { partnerId: { $in: memberIds }, paymentMethod: 'Withdrawal' } },
      {
        $group: {
          _id: '$partnerId',
          count: { $sum: 1 },
          amount: { $sum: '$amount' },
          statuses: { $addToSet: '$status' },
          lastAt: { $max: '$createdAt' },
        },
      },
      { $sort: { lastAt: -1 } },
    ]).toArray(),
    payoutAccounts.aggregate([
      { $match: { partnerId: { $in: memberIds } } },
      { $group: { _id: '$partnerId', count: { $sum: 1 }, lastAt: { $max: '$updatedAt' } } },
    ]).toArray(),
    stores.aggregate([
      { $match: { partnerId: { $in: memberIds } } },
      { $group: { _id: '$partnerId', count: { $sum: 1 }, statuses: { $addToSet: '$status' } } },
    ]).toArray(),
    storeProducts.aggregate([
      { $match: { partnerId: { $in: memberIds } } },
      { $group: { _id: '$partnerId', count: { $sum: 1 }, statuses: { $addToSet: '$status' } } },
    ]).toArray(),
    storeProducts.aggregate([
      { $match: { supplierType: 'partner', supplierId: { $in: memberIds } } },
      { $group: { _id: '$supplierId', count: { $sum: 1 }, statuses: { $addToSet: '$status' } } },
    ]).toArray(),
    campaigns.aggregate([
      { $match: { ownerId: { $in: memberIds } } },
      { $group: { _id: { owner: '$ownerId', status: '$status' }, count: { $sum: 1 } } },
    ]).toArray(),
    queue.aggregate([
      { $match: { partnerId: { $in: memberIds } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).toArray(),
    allocations.aggregate([
      { $match: { partnerId: { $in: memberIds } } },
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]).toArray(),
    growthCommissions.aggregate([
      { $match: { earnerId: { $in: memberIds } } },
      {
        $group: {
          _id: '$status',
          count: { $sum: 1 },
          amount: { $sum: '$amount' },
        },
      },
    ]).toArray(),
    mentorBonuses.aggregate([
      { $match: { mentorId: { $in: memberIds } } },
      { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
    ]).toArray(),
    products.aggregate([
      { $match: { supplierType: 'partner', supplierId: { $in: memberIds } } },
      { $group: { _id: '$supplierId', count: { $sum: 1 }, statuses: { $addToSet: '$status' } } },
    ]).toArray(),
    transactions.find({
      partnerId: { $in: memberIds },
      paymentMethod: 'Withdrawal',
    }).project({
      partnerId: 1, amount: 1, status: 1, reference: 1, payoutMode: 1, createdAt: 1,
    }).sort({ createdAt: -1 }).limit(5).toArray(),
  ]);

  const withdrawalCount = withdrawalGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0);
  const withdrawalAmount = withdrawalGroups.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  const withdrawalStatuses = await transactions.aggregate([
    { $match: { partnerId: { $in: memberIds }, paymentMethod: 'Withdrawal' } },
    { $group: { _id: '$status', count: { $sum: 1 }, amount: { $sum: '$amount' } } },
    { $sort: { count: -1 } },
  ]).toArray();

  const campaignRows = campaignGroups.map((row) => ({
    owner: label(row._id?.owner),
    status: row._id?.status ?? 'unknown',
    count: Number(row.count ?? 0),
  }));
  const commissionAmount = commissionGroups.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  const mentorAmount = mentorGroups.reduce((sum, row) => sum + Number(row.amount ?? 0), 0);
  const kycVerified = members.filter((row) => (row.kycStatus ?? '') === 'verified').length;
  const withBalance = members.filter((row) => Number(row.balance ?? 0) > 0).length;
  const withBonus = members.filter((row) => Number(row.bonusBalance ?? 0) > 0).length;
  const rankedAbovePartner = members.filter((row) => (row.commissionRank ?? 'Partner') !== 'Partner').length;
  const suspended = members.filter((row) => Boolean(row.suspendedAt)).length;

  const issues = [];
  if (withdrawalCount > 0) {
    issues.push({
      key: 'HISTORICAL_MEMBER_WITHDRAWALS',
      count: withdrawalCount,
      detail: 'Withdrawals were made by accounts that are currently unactivated members',
    });
  }
  if (withdrawalGroups.length > 0) {
    issues.push({
      key: 'MEMBERS_WITH_HISTORICAL_WITHDRAWALS',
      count: withdrawalGroups.length,
      detail: 'Member accounts with at least one withdrawal record',
    });
  }
  if (payoutAccountGroups.length > 0) {
    issues.push({
      key: 'MEMBERS_WITH_SAVED_PAYOUT_ACCOUNTS',
      count: payoutAccountGroups.length,
      detail: 'Members may have saved payout accounts from before the activation gate',
    });
  }
  if (campaignRows.length > 0) {
    issues.push({
      key: 'MEMBER_OWNED_CAMPAIGNS',
      count: campaignRows.reduce((sum, row) => sum + row.count, 0),
      detail: 'Campaigns already owned by member accounts',
    });
  }
  if (allocationGroups.length > 0) {
    issues.push({
      key: 'MEMBER_ALLOCATIONS',
      count: allocationGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      detail: 'Existing campaign allocations for member accounts',
    });
  }
  if (commissionGroups.length > 0) {
    issues.push({
      key: 'MEMBER_COMMISSION_ROWS',
      count: commissionGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      detail: 'Growth commission rows already attached to member earners',
    });
  }
  if (mentorGroups.length > 0) {
    issues.push({
      key: 'MEMBER_MENTOR_BONUSES',
      count: mentorGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      detail: 'Mentor bonus rows already attached to member mentors',
    });
  }

  const report = {
    generatedAt: new Date().toISOString(),
    members: {
      total: members.length,
      kycVerified,
      withBalance,
      withBonus,
      rankedAbovePartner,
      suspended,
      withdrawableBalanceNgn: round(members.reduce(
        (sum, row) => sum + Math.max(0, Number(row.balance ?? 0) - Math.max(0, Number(row.bonusBalance ?? 0))),
        0,
      )),
    },
    historicalWithdrawals: {
      rows: withdrawalCount,
      members: withdrawalGroups.length,
      amountNgn: round(withdrawalAmount),
      byStatus: withdrawalStatuses.map((row) => ({
        status: row._id ?? 'unknown',
        count: Number(row.count ?? 0),
        amountNgn: round(row.amount),
      })),
      samples: withdrawalSamples.map((row) => ({
        username: label(row.partnerId),
        amountNgn: round(row.amount),
        status: row.status,
        reference: row.reference,
        payoutMode: row.payoutMode,
        at: row.createdAt,
      })),
    },
    savedPayoutAccounts: {
      rows: payoutAccountGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      members: payoutAccountGroups.length,
      samples: payoutAccountGroups.map((row) => ({
        username: label(row._id),
        count: Number(row.count ?? 0),
        lastAt: row.lastAt ?? null,
      })),
    },
    stores: {
      rows: storeGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      samples: storeGroups.map((row) => ({
        username: label(row._id),
        count: Number(row.count ?? 0),
        statuses: row.statuses ?? [],
      })),
    },
    listings: {
      rows: listingGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      supplierListings: supplierListingGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      samples: listingGroups.map((row) => ({
        username: label(row._id),
        count: Number(row.count ?? 0),
        statuses: row.statuses ?? [],
      })),
    },
    campaigns: {
      rows: campaignRows.reduce((sum, row) => sum + row.count, 0),
      byStatus: campaignRows,
    },
    allocationQueue: {
      rows: queueGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      byStatus: queueGroups.map((row) => ({ status: row._id ?? 'unknown', count: Number(row.count ?? 0) })),
    },
    allocations: {
      rows: allocationGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      byStatus: allocationGroups.map((row) => ({ status: row._id ?? 'unknown', count: Number(row.count ?? 0) })),
    },
    growthCommissions: {
      rows: commissionGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      amount: round(commissionAmount),
      byStatus: commissionGroups.map((row) => ({
        status: row._id ?? 'unknown',
        count: Number(row.count ?? 0),
        amount: round(row.amount),
      })),
    },
    mentorBonuses: {
      rows: mentorGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      amount: round(mentorAmount),
      byStatus: mentorGroups.map((row) => ({
        status: row._id ?? 'unknown',
        count: Number(row.count ?? 0),
        amount: round(row.amount),
      })),
    },
    supplierProducts: {
      rows: supplierProductGroups.reduce((sum, row) => sum + Number(row.count ?? 0), 0),
      samples: supplierProductGroups.map((row) => ({
        username: label(row._id),
        count: Number(row.count ?? 0),
        statuses: row.statuses ?? [],
      })),
    },
    issues,
  };

  if (asJson) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`Member access audit at ${report.generatedAt}`);
    console.log(`Members: ${report.members.total}; KYC verified: ${kycVerified}; with cash: ${withBalance}; with bonus: ${withBonus}; ranked above Partner: ${rankedAbovePartner}`);
    console.log(`Historical withdrawals: ${withdrawalCount} row(s) by ${withdrawalGroups.length} member(s), ₦${round(withdrawalAmount).toLocaleString()}`);
    console.log(`Saved payout accounts: ${report.savedPayoutAccounts.rows} row(s) across ${report.savedPayoutAccounts.members} member(s)`);
    console.log(`Member stores: ${report.stores.rows}; member listings: ${report.listings.rows}; member supplier listings: ${report.listings.supplierListings}`);
    console.log(`Member campaigns: ${report.campaigns.rows}; member allocations: ${report.allocations.rows}; queue entries: ${report.allocationQueue.rows}`);
    console.log(`Member commissions: ${report.growthCommissions.rows} row(s), ₦${round(commissionAmount).toLocaleString()}; mentor bonuses: ${report.mentorBonuses.rows} row(s), ₦${round(mentorAmount).toLocaleString()}`);
    console.log(`Supplier products by members: ${report.supplierProducts.rows}`);
    if (issues.length === 0) {
      console.log('\nNo historical member-access exceptions found.');
    } else {
      console.log('\nHistorical exceptions');
      for (const issue of issues) console.log(`- [${issue.key}] ${issue.count} - ${issue.detail}`);
    }
    if (withdrawalSamples.length > 0) {
      console.log('\nRecent historical member withdrawals');
      for (const row of report.historicalWithdrawals.samples) {
        console.log(`- @${row.username}: ₦${row.amountNgn.toLocaleString()} ${row.status} ${row.reference} (${row.at})`);
      }
    }
  }
  return failOnIssues && issues.length > 0 ? 1 : 0;
};

main()
  .then((code) => { process.exitCode = code; })
  .catch((error) => {
    console.error(`member access audit failed: ${error?.message ?? error}`);
    process.exitCode = 2;
  })
  .finally(async () => {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect().catch(() => null);
    }
  });
