import { getSavedLanguage, resolveLangKey } from '../language/languages.js';
import { translate } from '../language/translations.js';

const CALENDAR_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

  const isItalian = resolveLangKey(language) === 'it';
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
export function formatMillions(amount, lang = getSavedLanguage()) {
  if (!amount || amount <= 0) return translate('detail.notDisclosed', lang);
  const isItalian = resolveLangKey(lang) === 'it';
  const locale = isItalian ? 'it-IT' : 'en-US';
  if (amount < 1_000_000) {
    return `$${Math.round(amount).toLocaleString(locale)}`;
  }
  const millions = Math.round((amount / 1_000_000) * 10) / 10;
  const formatted = millions.toLocaleString(locale, { maximumFractionDigits: 1, useGrouping: false });
  const unitKey = millions === 1 ? 'detail.million' : 'detail.millions';
  return `$${formatted} ${translate(unitKey, lang)}`;
}

/**
 * Normalize a timestamp value (Firestore Timestamp, Date, number, or ISO string)
 * into a serializable ISO string or number suitable for both Firestore and IndexedDB.
 * @param {*} value
 * @returns {string|number|null}
 */
export function normalizeTimestamp(value) {
  if (!value) return null;
  if (typeof value.toDate === 'function') {
    return value.toDate().toISOString();
  }
  if (value instanceof Date) {
    return value.toISOString();
  }
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000).toISOString();
  }
  if (typeof value === 'string' || typeof value === 'number') {
    return value;
  }
  return null;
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
  if (runtime < 60) return `${runtime}${translate('detail.minShort', lang)}`;
  return `${Math.floor(runtime / 60)}${translate('detail.hoursShort', lang)} ${runtime % 60}${translate('detail.minShort', lang)}`;
}

/**
 * Deduplicate an array of string values (used for UID lists).
 * @param {Array<string>} [values]
 * @returns {Array<string>}
 */
export function uniqueStrings(values) {
  return Array.isArray(values) ? [...new Set(values)] : [];
}
