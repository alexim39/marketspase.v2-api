import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import {
  TRANSFER_LIMITS,
  maskEmail,
  maskPhone,
  normalizeRecipientQuery,
  startOfLagosDay,
} from '../domain/Transfer.js';
import {
  CreateTransferUseCase,
  GetTransferContextUseCase,
} from './Transfer.usecases.js';

const person = (overrides = {}) => ({
  _id: overrides._id ?? 'sender-1',
  name: overrides.name ?? 'Chima',
  surname: overrides.surname ?? 'Okoro',
  username: overrides.username ?? 'chima',
  email: overrides.email ?? 'chima@example.com',
  phone: overrides.phone ?? '08000000000',
  balance: overrides.balance ?? 50_000,
  bonusBalance: overrides.bonusBalance ?? 0,
  accountState: overrides.accountState ?? 'partner',
  kycStatus: overrides.kycStatus ?? 'verified',
  suspendedAt: overrides.suspendedAt ?? null,
  role: overrides.role ?? 'user',
});

const query = (value) => ({
  select() { return this; },
  session() { return this; },
  lean: async () => value,
});

const buildFakes = ({ sender = person(), recipient = person({
  _id: 'recipient-1', name: 'Ada', surname: 'Nwosu', username: 'ada', email: 'ada@example.com', phone: '08011111111', balance: 5_000, bonusBalance: 2_000,
}), todayRows = [], existing = null } = {}) => {
  const people = new Map([
    [String(sender._id), sender],
    [String(recipient._id), recipient],
  ]);
  const transactions = [];
  const transfers = [];

  const partners = {
    findById(id) { return query(people.get(String(id)) ?? null); },
    findOne() { return query(recipient); },
    findOneAndUpdate(filter, update) {
      const person = people.get(String(filter._id));
      if (!person) return query(null);
      if (update.$inc?.balance) person.balance = Number(person.balance ?? 0) + Number(update.$inc.balance);
      return query(person);
    },
  };

  const transferModel = {
    findOne() { return query(existing); },
    find() { return query(todayRows); },
    create: async (docs) => {
      transfers.push(...docs);
      return docs;
    },
  };

  const transactionModel = {
    create: async (docs) => {
      const made = docs.map((doc) => ({ ...doc, _id: new mongoose.Types.ObjectId() }));
      transactions.push(...made);
      return made;
    },
  };

  const debitWithdrawable = async (_deps, { partnerId, amountNgn }) => {
    const person = people.get(String(partnerId));
    const available = Math.max(0, Number(person.balance) - Number(person.bonusBalance ?? 0));
    if (available < amountNgn) return { insufficient: true, withdrawable: available };
    person.balance = Number(person.balance) - Number(amountNgn);
    return {
      partner: person,
      withdrawableBalance: available - Number(amountNgn),
      bonusBalance: Number(person.bonusBalance ?? 0),
    };
  };

  return {
    partners,
    transactions: transactionModel,
    transfers: transferModel,
    debitWithdrawable,
    withMoneyTransaction: async (fn) => fn(null),
    transactionRows: transactions,
    transferRows: transfers,
    sender,
    recipient,
  };
};

describe('transfer policy helpers', () => {
  it('masks contact hints', () => {
    assert.equal(maskEmail('chima@example.com'), 'c****@example.com');
    assert.equal(maskPhone('08012345678'), '080*****678');
  });

  it('normalizes exact recipient identifiers', () => {
    assert.deepEqual(normalizeRecipientQuery('@Ada'), { kind: 'username', value: 'ada' });
    assert.deepEqual(normalizeRecipientQuery('Ada@Example.com'), { kind: 'email', value: 'ada@example.com' });
    assert.equal(normalizeRecipientQuery('+234 801 234 5678').kind, 'phone');
  });

  it('starts the transfer day at Lagos midnight', () => {
    const start = startOfLagosDay(new Date('2026-12-01T10:00:00.000Z'));
    assert.equal(start.toISOString(), '2026-11-30T23:00:00.000Z');
  });
});

describe('GetTransferContextUseCase', () => {
  it('reports only the withdrawable cash as sendable', async () => {
    const sender = person({ balance: 40_000, bonusBalance: 10_000 });
    const fakes = buildFakes({ sender });
    const context = new GetTransferContextUseCase({ partners: fakes.partners });
    const result = await context.execute({ partnerId: sender._id });
    assert.equal(result.balanceNgn, 40_000);
    assert.equal(result.bonusBalanceNgn, 10_000);
    assert.equal(result.availableNgn, 30_000);
    assert.equal(result.canSend, true);
    assert.equal(result.feeNgn, 0);
  });
});

describe('CreateTransferUseCase', () => {
  it('credits the recipient ordinary balance, never bonus, and writes paired ledger rows', async () => {
    const fakes = buildFakes();
    const sent = [];
    const usecase = new CreateTransferUseCase({
      ...fakes,
      notifier: { notifyCompleted: async (payload) => sent.push(payload) },
    });

    const result = await usecase.execute({
      senderId: fakes.sender._id,
      recipient: '@ada',
      amountNgn: 20_000,
      note: 'Lunch',
      idempotencyKey: 'transfer-key-001',
    });

    assert.equal(result.status, 'completed');
    assert.equal(result.amountNgn, 20_000);
    assert.equal(fakes.sender.balance, 30_000);
    assert.equal(fakes.sender.bonusBalance, 0);
    assert.equal(fakes.recipient.balance, 25_000);
    assert.equal(fakes.recipient.bonusBalance, 2_000);
    assert.equal(fakes.transactionRows.length, 2);
    assert.deepEqual(fakes.transactionRows.map((row) => row.direction).sort(), ['in', 'out']);
    assert.equal(fakes.transactionRows.find((row) => row.direction === 'in').transactionType, 'Credit');
    assert.equal(fakes.transactionRows.find((row) => row.direction === 'out').transactionType, 'Debit');
    assert.equal(fakes.transferRows.length, 1);
    assert.equal(sent.length, 1);
  });

  it('blocks sending bonus-only balance', async () => {
    const sender = person({ balance: 5_000, bonusBalance: 4_000 });
    const fakes = buildFakes({ sender });
    const usecase = new CreateTransferUseCase(fakes);
    await assert.rejects(
      () => usecase.execute({
        senderId: sender._id,
        recipient: '@ada',
        amountNgn: 3_000,
        idempotencyKey: 'transfer-key-002',
      }),
      /bonuses cannot be transferred/i,
    );
    assert.equal(fakes.transactionRows.length, 0);
  });

  it('blocks verified members from sending money until activation', async () => {
    const sender = person({ accountState: 'member', kycStatus: 'verified' });
    const fakes = buildFakes({ sender });
    const usecase = new CreateTransferUseCase(fakes);
    await assert.rejects(
      () => usecase.execute({
        senderId: sender._id,
        recipient: '@ada',
        amountNgn: 1_000,
        idempotencyKey: 'transfer-key-member',
      }),
      /Activate your partner account/i,
    );
    assert.equal(fakes.transactionRows.length, 0);
  });

  it('blocks senders who have not completed KYC', async () => {
    const sender = person({ kycStatus: 'pending' });
    const fakes = buildFakes({ sender });
    const usecase = new CreateTransferUseCase(fakes);
    await assert.rejects(
      () => usecase.execute({
        senderId: sender._id,
        recipient: '@ada',
        amountNgn: 1_000,
        idempotencyKey: 'transfer-key-kyc',
      }),
      /identity verification/i,
    );
    assert.equal(fakes.transactionRows.length, 0);
  });

  it('rejects self transfers', async () => {
    const sender = person({ _id: 'same-user' });
    const fakes = buildFakes({ sender, recipient: person({ _id: 'same-user', username: 'same' }) });
    const usecase = new CreateTransferUseCase(fakes);
    await assert.rejects(
      () => usecase.execute({
        senderId: sender._id,
        recipient: '@same',
        amountNgn: 1_000,
        idempotencyKey: 'transfer-key-003',
      }),
      /cannot send money to yourself/i,
    );
  });

  it('enforces the daily transfer limit', async () => {
    const fakes = buildFakes({
      todayRows: [{ amountNgn: TRANSFER_LIMITS.dailyNgn - 1_000 }],
    });
    const usecase = new CreateTransferUseCase(fakes);
    await assert.rejects(
      () => usecase.execute({
        senderId: fakes.sender._id,
        recipient: '@ada',
        amountNgn: 2_000,
        idempotencyKey: 'transfer-key-004',
      }),
      /daily transfer limit/i,
    );
  });

  it('returns the existing transfer for a replayed idempotency key', async () => {
    const existing = {
      _id: 'existing-transfer',
      reference: 'TRFEXISTING',
      senderId: 'sender-1',
      recipientId: 'recipient-1',
      amountNgn: 10_000,
      feeNgn: 0,
      currency: 'NGN',
      status: 'completed',
      senderSnapshot: { name: 'Chima Okoro', username: 'chima' },
      recipientSnapshot: { name: 'Ada Nwosu', username: 'ada' },
      createdAt: new Date(),
      completedAt: new Date(),
    };
    const fakes = buildFakes({ existing });
    const usecase = new CreateTransferUseCase(fakes);
    const result = await usecase.execute({
      senderId: fakes.sender._id,
      recipient: '@ada',
      amountNgn: 10_000,
      idempotencyKey: 'transfer-key-existing',
    });
    assert.equal(result.reference, 'TRFEXISTING');
    assert.equal(fakes.sender.balance, 50_000);
    assert.equal(fakes.transactionRows.length, 0);
  });
});
