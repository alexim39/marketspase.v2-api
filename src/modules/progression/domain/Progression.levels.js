/**
 * Four-rank journey ladder — pure rules, unit-testable without Mongo.
 *
 * The training/coaching ladder now uses the same four ranks as the
 * compensation plan: Partner → Builder → Leader → Ambassador. Commission
 * depth is still assigned on the Compensation desk; this ladder only decides
 * which training/coaching gate comes next.
 *
 * Older staged names (emerging_active, kingsman, ecl, etc.) normalize to the
 * nearest current rank on read, so existing progression rows are never
 * demoted or made unreadable.
 *
 * Gates auto-derive from COMPUTED signals (personal recruits, active team,
 * downline Leaders) and ATTESTED training milestones stored on the
 * progression record.
 */

export const LEVELS = ['partner', 'builder', 'leader', 'ambassador'];

export const LEVEL_LABELS = {
  partner: 'Partner',
  builder: 'Builder',
  leader: 'Leader',
  ambassador: 'Ambassador',
};

/** Legacy journey-stage values → current four-rank ladder. */
export const LEGACY_LEVEL_MAP = Object.freeze({
  prospect: 'partner',
  emerging_active: 'builder',
  qualified_active: 'builder',
  active: 'builder',
  kingsman: 'leader',
  ecl: 'leader',
  cell_leader: 'ambassador',
  g_leader: 'ambassador',
});

/** Always returns one of LEVELS; unknown values fall back to Partner. */
export const normalizeLevel = (level) => {
  const key = String(level ?? '').trim().toLowerCase();
  if (LEVELS.includes(key)) return key;
  return LEGACY_LEVEL_MAP[key] ?? 'partner';
};


/**
 * Confirmation responsiveness (training approvals). A pending request
 * older than this counts as stale — the upline bottleneck signal.
 */
export const STALE_CONFIRM_MS = 72 * 3600000;

/** Median of numbers (null when empty) — outlier-proof by construction. */
export const medianOf = (values) => {
  const sorted = [...(values ?? [])].filter((v) => Number.isFinite(v)).sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
};

/** Display string for a latency ("26h", "3d") — null when no data. */
export const formatLatency = (ms) => {
  if (ms == null || !Number.isFinite(ms)) return null;
  const hours = ms / 3600000;
  if (hours < 48) return `${Math.round(hours * 10) / 10}h`;
  return `${Math.round((hours / 24) * 10) / 10}d`;
};

/** Training milestones under upline confirmation (abuse-proofed). */
export const TRAINING_CONFIRM_KEYS = ['ipo', 'qsg', 'smo', 'leadership'];
export const TRAINING_KEY_LABELS = { ipo: 'Orientation', qsg: 'Selling', smo: 'Sales OS', leadership: 'Leadership' };

/**
 * All upline-confirmed milestones — training plus the trust legs that were
 * self-attested before (office / full-time / onboarding). Gates use
 * `confirmed()` for every key here, never bare `done`.
 */
export const CONFIRMABLE_KEYS = ['ipo', 'qsg', 'smo', 'leadership', 'fullTime', 'office', 'onboardingSession'];
export const CONFIRM_KEY_LABELS = {
  ipo: 'Orientation',
  qsg: 'Selling',
  smo: 'Sales OS',
  leadership: 'Leadership',
  fullTime: 'Full-time',
  office: 'Office',
  onboardingSession: 'Onboarding session',
};

/**
 * Leadership-skills thresholds (trailing windows, tunable in one place):
 * personal volume flowing, real prospect touches, a live downline, and a
 * visible community footprint (posts, event RSVPs or team reports).
 */
export const LEADERSHIP_THRESHOLDS = {
  touchesDays: 30,
  touchesMin: 3,
  communityDays: 30,
  communityMin: 1,
  rsvpDays: 90,
  rsvpMin: 1,
  reportsDays: 60,
  reportsMin: 1,
  responsiveDays: 90,
};

/**
 * Demonstrated leadership from live signals — pure, unit-testable.
 * Every leg must hold: active in business, working with people, someone
 * to support, a community footprint, and responsiveness to the downline.
 * `responsive` is `{medianMs|null, directStale}`: a null median (no
 * decisions in window) passes vacuously — there was nothing to respond
 * to — but a stale backlog fails unconditionally. Prior-rank completion
 * is structural (the upward walk guarantees it).
 * @returns {{met, missing}} `missing` holds human-readable shortfalls.
 */
export const leadershipSkills = (signals = {}) => {
  const missing = [];
  if (signals.maintenanceOk !== true) missing.push('personal volume flowing');
  if ((signals.touchedProspects ?? 0) < LEADERSHIP_THRESHOLDS.touchesMin) {
    missing.push(`${LEADERSHIP_THRESHOLDS.touchesMin}+ prospects touched in ${LEADERSHIP_THRESHOLDS.touchesDays}d`);
  }
  if ((signals.activeDownline ?? 0) < 1) missing.push('at least one active downline member');
  const footprint = (signals.communityPosts ?? 0) + (signals.eventRsvps ?? 0) + (signals.reportsSubmitted ?? 0);
  if (footprint < LEADERSHIP_THRESHOLDS.communityMin) {
    missing.push('a visible community footprint (posts, events or team reports)');
  }
  const responsive = signals.responsive ?? null;
  const directStale = responsive?.directStale ?? 0;
  if (directStale > 0) {
    missing.push(`${directStale} overdue training confirmation${directStale === 1 ? '' : 's'} awaiting your decision`);
  } else if (responsive?.medianMs != null && responsive.medianMs > STALE_CONFIRM_MS) {
    missing.push(`confirmation median ${formatLatency(responsive.medianMs)} — decide within 72h`);
  }
  return { met: missing.length === 0, missing };
};

/**
 * Entry gates. Each requirement: {key, label, action, met}.
 *
 * The ladder is training-led:
 *   Builder     Orientation + Selling + 1 personal recruit
 *   Leader      Sales OS + 3 personal recruits + 5 active team members
 *   Ambassador  Leadership course + 5 personal recruits + 3 downline Leaders
 *
 * `signals.recruits` counts personally referred direct children only;
 * system/campaign allocations do not qualify a sponsor. `activeDownline` is
 * any-depth activity and `downlineLeaders` is the stored Leader/Ambassador
 * count in the downline.
 */
/**
 * Confirmed training — the member marked it AND the upline verified it.
 * Gates on training use this, never bare `done` (self-attestation alone
 * must not open a gate).
 */
export const confirmed = (x) => x?.done === true && !!x?.confirmedAt;

export const gate = (level, signals = {}, m = {}) => {
  const req = (key, label, action, met, target = 1) => ({ key, label, action, target, met: met === true });
  switch (normalizeLevel(level)) {
    case 'builder':
      return [
        req('ipo', 'Complete Platform Orientation', 'Take Platform Orientation & Business Model in the Training Center', confirmed(m.ipo)),
        req('qsg', 'Complete Product Selling Essentials', 'Take Product Selling Essentials in the Training Center', confirmed(m.qsg)),
        req('recruits', 'Connect one personal recruit', 'Invite one partner through your own referral link', (signals.recruits ?? 0) >= 1, 1),
      ];
    case 'leader':
      return [
        req('smo', 'Complete Sales Operating System', 'Take Sales Operating System in the Training Center', confirmed(m.smo)),
        req('recruits', 'Connect 3 personal recruits', 'Invite three partners through your own referral link', (signals.recruits ?? 0) >= 3, 3),
        req('activeTeam', 'Grow 5 active team members', 'Activate 5 team members with recent orders', (signals.activeDownline ?? 0) >= 5, 5),
      ];
    case 'ambassador':
      return [
        req('leadership', 'Complete Team & Sales Leadership', 'Take Team & Sales Leadership in the Training Center', confirmed(m.leadership)),
        req('recruits', 'Connect 5 personal recruits', 'Invite five partners through your own referral link', (signals.recruits ?? 0) >= 5, 5),
        req('downlineLeaders', 'Raise 3 downline Leaders', 'Develop 3 downline members to Leader or Ambassador', (signals.downlineLeaders ?? 0) >= 3, 3),
      ];
    default:
      return [];
  }
};

/**
 * Walk the ladder from `from` upward while gates pass.
 * @returns {{level, next, percent, completed, missing, remainingActions}}
 */
export const resolveProgression = (signals = {}, m = {}, from = 'partner') => {
  let level = normalizeLevel(from);
  for (;;) {
    const idx = LEVELS.indexOf(level);
    const next = LEVELS[idx + 1] ?? null;
    if (!next) break;
    const reqs = gate(next, signals, m);
    if (reqs.length > 0 && reqs.every((r) => r.met)) {
      level = next;
      continue;
    }
    const met = reqs.filter((r) => r.met);
    return {
      level,
      next,
      percent: reqs.length > 0 ? Math.round((met.length / reqs.length) * 100) : 100,
      completed: met.map((r) => r.label),
      missing: reqs.filter((r) => !r.met),
      remainingActions: reqs.filter((r) => !r.met).map((r) => r.action),
    };
  }
  return { level, next: null, percent: 100, completed: [], missing: [], remainingActions: [] };
};

export const RANK = (level) => LEVELS.indexOf(normalizeLevel(level));

const DAY_MS = 86400000;

/**
 * Journey forecast — honest linear ETA for countable gates only.
 * Uses 30-day recruit pace; duplication legs (raise 3 downline Leaders)
 * return null because linear projection would mislead.
 * @param {object} signals live signals (recruits, activeDownline)
 * @param {Array} missing unresolved requirements [{key}]
 * @param {number|null} recruits30d recruits added in the last 30 days
 * @param {Date} now reference date
 * @returns {{remaining, pacePer30d, weeksOut, etaDate, stalled, basis, label}|null}
 */
export const forecastJourney = (signals = {}, missing = [], recruits30d = null, now = new Date()) => {
  const pace = Number(recruits30d);
  const pacePer30d = Number.isFinite(pace) && pace >= 0 ? pace : null;
  const targets = [];
  for (const r of missing ?? []) {
    if (r.key === 'recruits') targets.push({ key: r.key, remaining: Math.max(0, (r.target ?? 1) - (signals.recruits ?? 0)), kind: 'recruits' });
    else if (r.key === 'activeTeam') targets.push({ key: r.key, remaining: Math.max(0, (r.target ?? 5) - (signals.activeDownline ?? 0)), kind: 'actives' });
  }
  if (targets.length === 0) return null;
  const remaining = Math.max(...targets.map((t) => t.remaining));
  if (remaining <= 0) return null;
  const basis = 'at current 30-day pace';
  if (pacePer30d === null) return { remaining, pacePer30d: null, weeksOut: null, etaDate: null, stalled: false, basis, label: `${remaining} to go ${basis} — pace unknown yet` };
  if (pacePer30d <= 0) {
    return {
      remaining, pacePer30d: 0, weeksOut: null, etaDate: null, stalled: true, basis,
      label: `${remaining} to go — stalled: no recruits in the last 30 days`,
    };
  }
  const daysOut = Math.ceil((remaining / pacePer30d) * 30);
  const weeksOut = Math.max(1, Math.round(daysOut / 7));
  const etaDate = new Date(new Date(now).getTime() + daysOut * DAY_MS).toISOString();
  return {
    remaining, pacePer30d, weeksOut, etaDate, stalled: false, basis,
    label: `${remaining} to go ${basis} (${pacePer30d}/30d) — about ${weeksOut} week${weeksOut === 1 ? '' : 's'} out`,
  };
};
