import { ValidationException } from '../../../shared/domain/AppError.js';
import { open } from '../../../shared/security/fieldCrypto.js';
import { dobCalendarDate } from '../../../shared/domain/DateOfBirth.js';
import { lenientRole } from './PartnerRole.js';
import { partnerCapabilities } from './PartnerCapabilities.js';

const text = (value, field, { min = 2, max = 80 } = {}) => {
  const v = String(value ?? '').trim();
  if (v.length < min || v.length > max) throw new ValidationException(`Invalid ${field}`);
  return v;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Value Object: Email — normalized lowercase, never raw user input downstream.
 */
export const Email = {
  create(value) {
    const v = String(value ?? '').trim().toLowerCase();
    if (!EMAIL_RE.test(v) || v.length > 254) throw new ValidationException('Invalid email');
    return v;
  },
};

/**
 * Value Object: PlainPassword — strength floor enforced ONCE here
 * (legacy had none; min 6 is the single intentional tightening of this slice).
 */
export const PlainPassword = {
  create(value) {
    const v = String(value ?? '');
    if (v.length < 6 || v.length > 128) {
      throw new ValidationException('Password must be between 6 and 128 characters');
    }
    return v;
  },
};

/**
 * Domain Entity factory for signup — pure, no Express/Mongoose/bcrypt.
 * Hashing happens in infrastructure (`BcryptPasswordHasher`); the entity
 * only carries validated plain values plus derived username base.
 *
 * @param {{name,surname,email,phone,password,tnc}} input (Zod-whitelisted)
 */
export const createSignupEntity = (input) => {
  const entity = {
    name: text(input.name, 'name'),
    surname: text(input.surname, 'surname'),
    email: Email.create(input.email),
    phone: text(input.phone, 'phone', { min: 7, max: 20 }),
    password: PlainPassword.create(input.password),
    tnc: input.tnc ?? false,
  };
  const campaign = String(input.campaign ?? '').trim();
  if (campaign) {
    entity.campaignCode = text(campaign, 'campaign', { min: 3, max: 64 });
  }
  const ref = String(input.ref ?? '').trim();
  if (ref) entity.referralCode = text(ref, 'ref', { min: 1, max: 80 });
  const lead = String(input.lead ?? '').trim();
  if (/^[a-fA-F0-9]{24}$/.test(lead)) entity.leadId = lead;
  return entity;
};

/** Username rule preserved from legacy: first-initial + surname, lowercased. */
export const baseUsernameFor = (name, surname) =>
  (name.charAt(0) + surname).toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * Lean repository reads return the sealed values exactly as stored. Open the
 * PII fields that are not covered by the model's find hooks (DOB) and keep the
 * address safe for callers that bypass those hooks.
 */
const openPartnerPii = (partner) => {
  if (partner.dobDatePicker !== undefined) {
    partner.dobDatePicker = dobCalendarDate(open(partner.dobDatePicker));
  }
  if (partner.address && typeof partner.address === 'object') {
    for (const key of ['street', 'city', 'state', 'country']) {
      const value = partner.address[key];
      if (value !== undefined && value !== null && value !== '') {
        partner.address[key] = open(value);
      }
    }
  }
};

/** Strip secrets before anything leaves the Application layer. */
export const toSafePartner = (doc) => {
  const o = typeof doc.toObject === 'function' ? doc.toObject() : { ...doc };
  openPartnerPii(o);
  delete o.password;
  delete o.resetPasswordToken;
  delete o.resetPasswordExpires;
  delete o.emailVerificationTokenHash;
  delete o.emailVerificationExpires;
  if (o._id) o.id = String(o._id);
  // Legacy accounts predate verification and stay verified.
  o.emailVerified = o.emailVerified !== false;
  o.accountState = o.accountState === 'member' ? 'member' : 'partner';
  o.kycStatus = o.kycStatus ?? 'verified';
  o.commissionRank = ['Partner', 'Builder', 'Leader', 'Ambassador'].includes(o.commissionRank)
    ? o.commissionRank
    : 'Partner';
  // Canonical role casing (absorbs legacy 'User'/'admin' free-text).
  o.role = lenientRole(o.role);
  // Suspension flag for admin tooling (timestamps stay for audit detail).
  o.suspended = !!o.suspendedAt;
  o.bonusBalance = Math.max(0, Number(o.bonusBalance ?? 0));
  o.withdrawableBalance = Math.max(0, Number(o.balance ?? 0) - o.bonusBalance);
  o.capabilities = partnerCapabilities(o);
  return o;
};
