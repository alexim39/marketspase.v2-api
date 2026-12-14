import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MARKETSPASE_ALTERNATIVE,
  MARKETSPASE_ONE_LINER,
  formatHandoffGuide,
  formatObjectionGuide,
  formatPlatformKnowledge,
  formatResponseRules,
} from './Ora.knowledge.js';

test('the canonical MarketSpase one-liner is the approved wording', () => {
  assert.equal(
    MARKETSPASE_ONE_LINER,
    'MarketSpase is an AI-based, product-backed online business. The platform brings the interest, I plan the work and prepare the busywork, and you approve the next move. You can start free and decide on activation later.',
  );
});

test('the fuller alternative keeps the approved positioning without overclaiming', () => {
  assert.match(MARKETSPASE_ALTERNATIVE, /digital network marketing platform powered by AI/i);
  assert.match(MARKETSPASE_ALTERNATIVE, /time they already spend online/i);
  assert.match(MARKETSPASE_ALTERNATIVE, /product-backed business/i);
  assert.match(MARKETSPASE_ALTERNATIVE, /skip the chasing/i);
  assert.match(MARKETSPASE_ALTERNATIVE, /no cold calls/i);
  assert.match(MARKETSPASE_ALTERNATIVE, /no forced inventory or repeat buying/i);
  assert.match(MARKETSPASE_ALTERNATIVE, /plans the work, prepares the busywork and operates after your approval/i);
  assert.match(MARKETSPASE_ALTERNATIVE, /stay the CEO/i);
  assert.doesNotMatch(MARKETSPASE_ALTERNATIVE, /Ora runs your business|you just approve/i);
});

test('platform knowledge offers one short and one fuller explanation', () => {
  const facts = formatPlatformKnowledge();
  assert.match(facts, /One line:/);
  assert.match(facts, /Fuller alternative:/);
  assert.match(facts, /Do not use both explanations in one reply/);
});

test('platform knowledge carries the approved hybrid business-model definition', () => {
  const facts = formatPlatformKnowledge();
  assert.ok(facts.includes(
    'MarketSpase combines a product marketplace and partner storefronts with supplier drop-shipping, '
    + 'supported by a network-marketing commission model tied to product activity.',
  ));
  assert.match(facts, /drop-shipping is not the entire business/i);
  assert.match(facts, /MarketSpase-owned products and store stock use other fulfilment paths/i);
});

test('platform knowledge carries the offer, activation, member journey and costs', () => {
  const facts = formatPlatformKnowledge();
  assert.match(facts, /AI-based, product-backed online business/);
  assert.match(facts, /Signature Clothing Set/);
  assert.match(facts, /₦38,000/);
  assert.match(facts, /identity check \(KYC\)/i);
  assert.match(facts, /new account is a member/i);
  assert.match(facts, /fair allocation/i);
  assert.match(facts, /three priorities and one momentum item/i);
  assert.match(facts, /Platform Orientation & Business Model/);
  assert.match(facts, /Product Selling Essentials/);
  assert.match(facts, /Drop-Shipping & Supplier Playbook/);
  assert.match(facts, /mentor bonus/i);
  assert.match(facts, /store service fee/i);
  assert.match(facts, /Sell a product/i);
  assert.match(facts, /admin must approve/i);
  assert.match(facts, /held in escrow/i);
  assert.match(facts, /nearby products/i);
  assert.match(facts, /never promise/i);
  assert.doesNotMatch(facts, /Diamond Project/);
});

test('platform knowledge explains store fee policy, split checkout and escrow windows', () => {
  const facts = formatPlatformKnowledge();
  assert.match(facts, /absorbs the actual Paystack fee variance/i);
  assert.match(facts, /quoted reseller margin is protected/i);
  assert.match(facts, /split into one order per supplier group/i);
  assert.match(facts, /delivery is charged per group/i);
  assert.match(facts, /after delivery plus the return window/i);
  assert.match(facts, /supplier payout is released after the buyer-protection window/i);
});

test('platform knowledge explains member earnings and the cash-out activation gate', () => {
  const facts = formatPlatformKnowledge();
  assert.match(facts, /Members can already use the platform, sell, resell, own a store, fund campaigns, earn commissions, receive bonuses and progress through ranks before activation/i);
  assert.match(facts, /Activation is the cash-out gate/i);
  assert.match(facts, /unlocks withdrawals and outgoing wallet transfers/i);
  assert.match(facts, /return.*member status with cash-out locked again/i);
});

test('platform knowledge keeps wholesale stock non-commissionable', () => {
  const facts = formatPlatformKnowledge();
  assert.match(facts, /wholesale\/resale stock purchases are trade capital/i);
  assert.match(facts, /not commissionable by default/i);
  assert.match(facts, /personal purchases remain commissionable/i);
});

test('activation plan facts are non-negotiable and cannot collapse to one plan', () => {
  const facts = formatPlatformKnowledge();
  assert.match(facts, /ACTIVATION PLANS — EXACTLY TWO \(NON-NEGOTIABLE\)/);
  assert.match(facts, /Essential is ₦12,500/);
  assert.match(facts, /Signature is ₦38,000/);
  assert.match(facts, /Never say there is one plan/);
  assert.match(facts, /never say there is no starter package or tier/i);
  assert.match(facts, /If an earlier message in this conversation says one plan/i);
});

test('platform knowledge explains both plans, the cash-only rule and the lifetime upgrade', () => {
  const facts = formatPlatformKnowledge();
  assert.match(facts, /Essential Clothing Set/);
  assert.match(facts, /Signature Clothing Set/);
  assert.match(facts, /₦12,500/);
  assert.match(facts, /₦38,000/);
  assert.match(facts, /₦800/);
  assert.match(facts, /cash; bonus credit unlocks after activation/i);
  assert.match(facts, /upgrade to Signature at any time/i);
  assert.match(facts, /no deadline/i);
  assert.match(facts, /does not change rank, commission depth or partner rights/i);
});

test('objection guide covers the high-frequency new-member questions', () => {
  const guide = formatObjectionGuide();
  for (const phrase of [
    'pyramid', 'pitch my friends', 'lost money', 'worried about the money',
    'don\'t have time', 'not a salesperson', 'proof', 'think about it',
    'Do I have to recruit', 'every day',
  ]) {
    assert.match(guide, new RegExp(phrase, 'i'));
  }
});

test('response rules enforce brevity and human language', () => {
  const rules = formatResponseRules();
  assert.match(rules, /under 60 words/i);
  assert.match(rules, /under 100 words/i);
  assert.match(rules, /one question or one next step/i);
  assert.match(rules, /never claim to be human/i);
  assert.match(rules, /former, legacy or alternative platform name/i);
  assert.match(rules, /displayed price or money that left the wallet/i);
});

test('handoff guide is consent-aware and approval-first', () => {
  const guide = formatHandoffGuide();
  assert.match(guide, /prefer not to be contacted yet/i);
  assert.match(guide, /support ticket/i);
  assert.match(guide, /never share contact details/i);
  assert.match(guide, /before the member approves/i);
});
