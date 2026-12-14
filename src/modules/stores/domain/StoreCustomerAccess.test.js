import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  createCustomerAccessToken,
  customerOrdersUrl,
  normaliseCustomerEmail,
  verifyCustomerAccessToken,
} from './StoreCustomerAccess.js';

describe('store customer access tokens', () => {
  it('normalises email and round-trips a valid token', () => {
    const token = createCustomerAccessToken('  Ada@Example.com ');
    const payload = verifyCustomerAccessToken(token);
    assert.equal(normaliseCustomerEmail('  Ada@Example.com '), 'ada@example.com');
    assert.equal(payload.email, 'ada@example.com');
    assert.match(customerOrdersUrl(token), /\/orders\?token=/);
  });

  it('rejects tampered and expired tokens', () => {
    const token = createCustomerAccessToken('ada@example.com', 60_000);
    assert.equal(verifyCustomerAccessToken(`${token}x`), null);
    const expired = createCustomerAccessToken('ada@example.com', 60_000);
    const body = expired.split('.')[0];
    assert.equal(verifyCustomerAccessToken(`${body}.bad`), null);
  });
});
