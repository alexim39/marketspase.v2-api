/**
 * Calendar-date handling for dates of birth.
 *
 * DOB is a calendar fact, not an instant. Legacy writes converted a local
 * midnight to a UTC timestamp (for example `1996-05-14` became
 * `1996-05-13T23:00:00.000Z` in Lagos), which shifted both the displayed day
 * and the derived birthday parts. Normalize every read/write to the Lagos
 * calendar day and store it as `YYYY-MM-DD`.
 */
const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;
const ISO_LIKE = /^\d{4}-\d{2}-\d{2}T/;
const LAGOS = 'Africa/Lagos';

const formatter = new Intl.DateTimeFormat('en-GB', {
  timeZone: LAGOS,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const lagosDate = (date) => {
  const parts = formatter.formatToParts(date);
  const year = parts.find((part) => part.type === 'year')?.value;
  const month = parts.find((part) => part.type === 'month')?.value;
  const day = parts.find((part) => part.type === 'day')?.value;
  return year && month && day ? `${year}-${month}-${day}` : null;
};

/** Return `YYYY-MM-DD` for a DOB value, or null when it is empty/invalid. */
export const dobCalendarDate = (value) => {
  if (value === null || value === undefined) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : lagosDate(value);
  }
  const text = String(value).trim();
  if (!text) return null;
  if (DATE_ONLY.test(text)) return text;
  if (ISO_LIKE.test(text)) {
    const date = new Date(text);
    return Number.isNaN(date.getTime()) ? text.slice(0, 10) : lagosDate(date);
  }
  // Legacy Mongoose values can arrive as a locale date string.
  const parsed = new Date(text);
  if (!Number.isNaN(parsed.getTime()) && /\d{4}/.test(text)) return lagosDate(parsed);
  return text;
};

/** Birthday month/day derived from the normalized calendar date. */
export const dobCalendarParts = (value) => {
  const date = dobCalendarDate(value);
  const match = date?.match(DATE_ONLY);
  if (!match) return { dobMonth: null, dobDay: null };
  return { dobMonth: Number(match[2]), dobDay: Number(match[3]) };
};
