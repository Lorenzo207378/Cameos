import { translateLabel } from '../language/translations.js';

const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}/;

/** @param {string|Date|number} value */
function parseCalendarDate(value) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (CALENDAR_DATE_PATTERN.test(text)) return new Date(`${text.slice(0, 10)}T00:00:00Z`);
  return new Date(value instanceof Date ? value.getTime() : value);
}

/**
 * Compact counts with at most one decimal, omitting trailing zeroes.
 * Truncate towards zero: hundreds for thousands, hundred-thousands for millions.
 * Italian uses "mila" / "mln"; other languages use "K" / "M".
 * @param {number} value
 * @param {string} [language='it-IT']
 * @returns {string}
 */
export function formatNumber(value, language = 'it-IT') {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';

  const isItalian = String(language || 'it-IT').trim().toLowerCase().split('-')[0] === 'it';
  const locale = isItalian ? 'it-IT' : 'en-US';
  const magnitude = Math.abs(value);
  if (magnitude < 1000) return value.toLocaleString(locale);

  const isMillion = magnitude >= 1000000;
  const step = isMillion ? 100000 : 100;
  const compact = Math.trunc(value / step) / 10;
  const number = compact.toLocaleString(locale, { maximumFractionDigits: 1, useGrouping: false });
  const suffix = isItalian ? (isMillion ? ' mln' : ' mila') : (isMillion ? 'M' : 'K');
  return number + suffix;
}

/**
 * @param {number} amount
 * @param {string} [lang]
 * @returns {string}
 */
export function formatMillions(amount, lang = undefined) {
  return amount > 0
    ? `$${(amount / 1_000_000).toFixed(0)} ${translateLabel('detail.millions', lang)}`
    : translateLabel('detail.notDisclosed', lang);
}

/**
 * Format a complete date according to the selected language.
 * Handles YYYY-MM-DD cleanly without timezone offset shift.
 * @param {string|Date|number} date
 * @param {string} [language='it-IT']
 * @param {Intl.DateTimeFormatOptions} [options]
 * @returns {string}
 */
export function formatDate(date, language = 'it-IT', options = { day: 'numeric', month: 'long', year: 'numeric' }) {
  if (date === null || date === undefined || date === '') return '—';

  try {
    const dateStr = String(date).trim();
    if (typeof date === 'string' && /^\d{4}$/.test(dateStr)) return dateStr;

    const isISODate = typeof date === 'string' && CALENDAR_DATE_PATTERN.test(dateStr);
    const parsedDate = parseCalendarDate(date);

    if (isNaN(parsedDate.getTime())) {
      return dateStr || '—';
    }

    const locale = language || 'it-IT';
    /** @type {Intl.DateTimeFormatOptions} */
    const formatOptions = {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      ...(isISODate ? { timeZone: 'UTC' } : {}),
      ...options
    };

    return new Intl.DateTimeFormat(locale, formatOptions).format(parsedDate);
  } catch {
    return String(date) || '—';
  }
}

/**
 * Calcola l'età in anni a partire dalla data di nascita rispetto alla data odierna (o data di decesso).
 * @param {string|Date|number} birthDate
 * @param {string|Date|number|null} [deathDate=null]
 * @returns {number|null}
 */
export function calculateAge(birthDate, deathDate = null) {
  if (birthDate === null || birthDate === undefined || birthDate === '') return null;
  try {
    const birth = parseCalendarDate(birthDate);
    if (isNaN(birth.getTime())) return null;

    const targetDate = deathDate === null || deathDate === undefined || deathDate === '' ? new Date() : parseCalendarDate(deathDate);
    if (isNaN(targetDate.getTime())) return null;

    let age = targetDate.getUTCFullYear() - birth.getUTCFullYear();
    const monthDiff = targetDate.getUTCMonth() - birth.getUTCMonth();
    if (monthDiff < 0 || (monthDiff === 0 && targetDate.getUTCDate() < birth.getUTCDate())) {
      age--;
    }
    return age >= 0 ? age : null;
  } catch {
    return null;
  }
}

/**
 * Format a runtime in minutes into a localized hours/minutes string (e.g. "2h 15m" or "45m").
 * @param {number|null|undefined} runtime
 * @param {string} [lang]
 * @returns {string|null}
 */
export function formatRuntime(runtime, lang = undefined) {
  if (!runtime || runtime <= 0) return null;
  if (runtime < 60) return `${runtime}${translateLabel('detail.minShort', lang)}`;
  return `${Math.floor(runtime / 60)}${translateLabel('detail.hoursShort', lang)} ${runtime % 60}${translateLabel('detail.minShort', lang)}`;
}

/**
 * Format a friend request date label from `sentAt` or `createdAt`.
 * @param {Object} [req]
 * @returns {string}
 */
export function formatRequestDate(req) {
  if (req?.sentAt) return req.sentAt;
  if (!req?.createdAt) return '';
  const parsed = new Date(req.createdAt);
  return Number.isNaN(parsed.getTime()) ? String(req.createdAt) : parsed.toLocaleDateString();
}

/**
 * Insert extra items at random positions into a shallow copy of baseList.
 * @template T
 * @param {Array<T>} baseList
 * @param {Array<T>} extraItems
 * @returns {Array<T>}
 */
export function insertRandomly(baseList, extraItems) {
  const merged = [...baseList];
  for (const item of extraItems) {
    const index = Math.floor(Math.random() * (merged.length + 1));
    merged.splice(index, 0, item);
  }
  return merged;
}
