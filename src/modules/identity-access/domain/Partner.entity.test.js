import test from 'node:test';
import assert from 'node:assert/strict';
import { toSafePartner } from './Partner.entity.js';
import { seal } from '../../../shared/security/fieldCrypto.js';

test('safe partner decrypts sealed DOB and address from lean reads', () => {
  const safe = toSafePartner({
    _id: '507f1f77bcf86cd799439011',
    name: 'Ada',
    surname: 'Okafor',
    email: 'ada@example.com',
    phone: '08031234567',
    password: 'hash',
    balance: 1000,
    bonusBalance: 100,
    kycStatus: 'verified',
    dobDatePicker: seal('1992-04-18'),
    address: {
      street: seal('12 Market Road'),
      city: seal('Port Harcourt'),
      state: seal('Rivers'),
      country: seal('Nigeria'),
    },
  });

  assert.equal(safe.dobDatePicker, '1992-04-18');
  assert.deepEqual(
    {
      street: safe.address.street,
      city: safe.address.city,
      state: safe.address.state,
      country: safe.address.country,
    },
    {
      street: '12 Market Road',
      city: 'Port Harcourt',
      state: 'Rivers',
      country: 'Nigeria',
    },
  );
  assert.equal(safe.password, undefined);
});

test('safe partner recovers the Lagos calendar date from a legacy timestamp', () => {
  const safe = toSafePartner({
    _id: '507f1f77bcf86cd799439013',
    name: 'Ada',
    surname: 'Okafor',
    email: 'ada@example.com',
    phone: '08031234567',
    balance: 0,
    dobDatePicker: seal('1996-05-13T23:00:00.000Z'),
  });

  assert.equal(safe.dobDatePicker, '1996-05-14');
});

test('safe partner leaves plain DOB values unchanged', () => {
  const safe = toSafePartner({
    _id: '507f1f77bcf86cd799439012',
    name: 'Ada',
    surname: 'Okafor',
    email: 'ada@example.com',
    phone: '08031234567',
    balance: 0,
    dobDatePicker: '1992-04-18',
  });

  assert.equal(safe.dobDatePicker, '1992-04-18');
});
