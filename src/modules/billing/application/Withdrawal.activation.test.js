import test from 'node:test';
import assert from 'node:assert/strict';
import { CreateWithdrawalUseCase } from './Withdrawal.usecases.js';

const build = (wallet) => {
  let paystackTouched = false;
  const usecase = new CreateWithdrawalUseCase({
    partners: {
      findById: () => ({
        select: () => ({ lean: async () => wallet }),
      }),
    },
    transactions: { create: async () => { throw new Error('must not create a transaction'); } },
    paystack: {
      enabled: true,
      resolveAccount: async () => { paystackTouched = true; return { accountName: 'Ada' }; },
    },
    autoPayout: false,
  });
  return {
    usecase,
    touched: () => paystackTouched,
  };
};

const withdraw = (usecase) => usecase.execute({
  partnerId: 'p1',
  bankCode: '058',
  bankName: 'GTBank',
  accountNumber: '0123456789',
  amountNgn: 1000,
});

test('an unactivated verified member cannot withdraw', async () => {
  const fake = build({
    balance: 4000,
    bonusBalance: 0,
    accountState: 'member',
    kycStatus: 'verified',
  });
  await assert.rejects(withdraw(fake.usecase), /Activate your account/i);
  assert.equal(fake.touched(), false);
});

test('an activated partner still needs verified KYC to withdraw', async () => {
  const fake = build({
    balance: 4000,
    bonusBalance: 0,
    accountState: 'partner',
    kycStatus: 'pending',
  });
  await assert.rejects(withdraw(fake.usecase), /identity verification/i);
  assert.equal(fake.touched(), false);
});

test('a suspended partner cannot withdraw', async () => {
  const fake = build({
    balance: 4000,
    bonusBalance: 0,
    accountState: 'partner',
    kycStatus: 'verified',
    suspendedAt: new Date(),
  });
  await assert.rejects(withdraw(fake.usecase), /suspended/i);
  assert.equal(fake.touched(), false);
});
