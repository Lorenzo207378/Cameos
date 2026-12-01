// Add supported TMDB locales here; the first entry is the application fallback.
export const SUPPORTED_LANGUAGES = Object.freeze(['it-IT', 'en-US']);
export const SUPPORTED_LANGUAGE_KEYS = Object.freeze(
  SUPPORTED_LANGUAGES.map((locale) => locale.split('-')[0].toLowerCase())
);
export const DEFAULT_LANGUAGE = SUPPORTED_LANGUAGES[0];
export const DEFAULT_LANGUAGE_KEY = SUPPORTED_LANGUAGE_KEYS[0];

/**
 * Normalize language tag ('it' | 'it-IT' -> 'it-IT', 'en' | 'en-US' -> 'en-US').
 * @param {string} [language='it-IT']
 * @returns {string}
 */
export function normalizeLanguage(language = DEFAULT_LANGUAGE) {
  if (!language) return DEFAULT_LANGUAGE;
  const clean = String(language).trim().toLowerCase();
  const key = clean.split('-')[0];
  return SUPPORTED_LANGUAGES.find((locale) => locale.toLowerCase() === clean) ||
    SUPPORTED_LANGUAGES.find((locale) => locale.split('-')[0].toLowerCase() === key) || language;
}

/**
 * Resolve a supported short language key from a language tag.
 * @param {string} [lang='it']
 * @returns {'it'|'en'}
 */
export function resolveLangKey(lang = DEFAULT_LANGUAGE_KEY) {
  const key = String(lang || DEFAULT_LANGUAGE_KEY).trim().toLowerCase().split('-')[0];
  return /** @type {'it'|'en'} */ (SUPPORTED_LANGUAGE_KEYS.includes(key) ? key : DEFAULT_LANGUAGE_KEY);
}
