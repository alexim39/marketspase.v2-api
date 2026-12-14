import crypto from 'node:crypto';
import { storePublicUrl } from './StoreOrderAccess.js';

const secret = () => (
  process.env.STORE_CUSTOMER_TOKEN_SECRET
  || process.env.JWTTOKENSECRET
  || 'marketspase-store-customer-dev'
);

const sign = (payload) => crypto.createHmac('sha256', secret()).update(payload).digest('base64url');

export const normaliseCustomerEmail = (email) => String(email ?? '').trim().toLowerCase();

/** Short-lived magic-link token for a customer's order history. */
export const createCustomerAccessToken = (email, ttlMs = 30 * 60 * 1000) => {
  const clean = normaliseCustomerEmail(email);
  if (!clean || !clean.includes('@')) throw new Error('Invalid customer email');
  const body = Buffer.from(JSON.stringify({
    email: clean,
    exp: Date.now() + Math.max(Number(ttlMs) || 0, 60_000),
  })).toString('base64url');
  return `${body}.${sign(body)}`;
};

export const verifyCustomerAccessToken = (token) => {
  const raw = String(token ?? '').trim();
  const [body, signature] = raw.split('.');
  if (!body || !signature) return null;
  const expected = sign(body);
  if (signature.length !== expected.length) return null;
  try {
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (!payload?.email || !Number.isFinite(Number(payload.exp)) || Number(payload.exp) < Date.now()) {
      return null;
    }
    return { email: normaliseCustomerEmail(payload.email), exp: Number(payload.exp) };
  } catch {
    return null;
  }
};

export const customerOrdersUrl = (token) => (
  `${storePublicUrl()}/orders?token=${encodeURIComponent(token)}`
);
