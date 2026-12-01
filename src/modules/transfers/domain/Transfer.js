import { ValidationException } from '../../../shared/domain/AppError.js';

const envAmount = (name, fallback) => {
  const value = Number(process.env[name]);
  return Number.isFinite(value) && value > 0 ? value : fallback;
};

/**
 * Wallet-to-wallet transfer policy.
 *
 * Only settled withdrawable cash can be sent. Incoming transfers always land
 * in the normal `balance` bucket, so recipients can withdraw or spend them.
 */
export const TRANSFER_LIMITS = Object.freeze({
  minNgn: envAmount('TRANSFER_MIN_NGN', 100),
  maxNgn: envAmount('TRANSFER_MAX_NGN', 100_000),
  dailyNgn: envAmount('TRANSFER_DAILY_LIMIT_NGN', 500_000),
});

export const TRANSFER_CURRENCY = 'NGN';

export const normalizeTransferAmount = (value) => {
  const amount = Math.round(Number(value) * 100) / 100;
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new ValidationException('Enter a valid transfer amount');
  }
  if (amount < TRANSFER_LIMITS.minNgn) {
    throw new ValidationException(`Minimum transfer is ₦${TRANSFER_LIMITS.minNgn.toLocaleString()}`);
  }
  if (amount > TRANSFER_LIMITS.maxNgn) {
    throw new ValidationException(`Maximum transfer is ₦${TRANSFER_LIMITS.maxNgn.toLocaleString()}`);
  }
  return amount;
};

export const normalizeTransferNote = (value) => String(value ?? '')
  .replace(/[\u0000-\u001f\u007f]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim()
  .slice(0, 140);

export const transferReference = (now = Date.now()) =>
  `TRF${now.toString(36).toUpperCase()}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

export const buildDisplayName = (person = {}) => {
  const full = [person.name, person.surname].filter(Boolean).join(' ').trim();
  return full || String(person.username ?? '').trim() || 'MarketSpase member';
};

export const maskEmail = (value) => {
  const email = String(value ?? '').trim();
  const at = email.indexOf('@');
  if (at <= 0) return '';
  const local = email.slice(0, at);
  const domain = email.slice(at);
  const visible = local.slice(0, 1);
  return `${visible}${'*'.repeat(Math.min(4, Math.max(2, local.length - 1)))}${domain}`;
};

export const maskPhone = (value) => {
  const digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length < 6) return '';
  return `${digits.slice(0, 3)}${'*'.repeat(Math.max(2, digits.length - 6))}${digits.slice(-3)}`;
};

/** Exact-match lookup only - no directory browsing or partial disclosure. */
export const normalizeRecipientQuery = (raw) => {
  const text = String(raw ?? '').trim();
  if (text.length < 3 || text.length > 120) {
    throw new ValidationException('Enter a username, email or phone number');
  }
  if (text.startsWith('@')) {
    return { kind: 'username', value: text.slice(1).toLowerCase() };
  }
  if (text.includes('@')) {
    return { kind: 'email', value: text.toLowerCase() };
  }
  const digits = text.replace(/\D/g, '');
  if (digits.length >= 7 && digits.length === text.replace(/[\s()+-]/g, '').length) {
    return { kind: 'phone', value: digits };
  }
  return { kind: 'username_or_email', value: text.toLowerCase() };
};

export const recipientFilter = (normalized) => {
  switch (normalized.kind) {
    case 'username': return { username: normalized.value };
    case 'email': return { email: normalized.value };
    case 'phone': {
      const phones = new Set([normalized.value]);
      if (normalized.value.startsWith('0') && normalized.value.length === 11) {
        phones.add(`234${normalized.value.slice(1)}`);
      }
      if (normalized.value.startsWith('234') && normalized.value.length === 13) {
        phones.add(`0${normalized.value.slice(3)}`);
      }
      return { phone: { $in: [...phones] } };
    }
    default:
      return { $or: [{ username: normalized.value }, { email: normalized.value }] };
  }
};

/**
 * Start of the current Africa/Lagos day, represented as a UTC Date.
 * Nigeria has no daylight-saving offset, so this is stable.
 */
export const startOfLagosDay = (now = new Date()) => {
  const offsetMs = 60 * 60 * 1000;
  const local = new Date(now.getTime() + offsetMs);
  const startLocal = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate());
  return new Date(startLocal - offsetMs);
};
