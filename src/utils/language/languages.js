// Add supported TMDB locales here; the first entry is the application fallback.
const SUPPORTED_LANGUAGES = Object.freeze(['it-IT', 'en-US']);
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

const STORAGE_LANG_KEY = 'cameos_language';

/**
 * Legge la lingua attiva salvata localmente o dal browser ('it' | 'en').
 * @returns {'it'|'en'}
 */
export function getSavedLanguage() {
  if (typeof window === 'undefined') return /** @type {'it'|'en'} */ (DEFAULT_LANGUAGE_KEY);
  try {
    const saved = localStorage.getItem(STORAGE_LANG_KEY);
    if (saved) return resolveLangKey(saved);
    return resolveLangKey(navigator.language || DEFAULT_LANGUAGE_KEY);
  } catch {
    return /** @type {'it'|'en'} */ (DEFAULT_LANGUAGE_KEY);
  }
}

/**
 * Normalizza e persiste la lingua attiva in localStorage, restituendo la chiave risolta ('it' | 'en').
 * @param {string} lang
 * @returns {'it'|'en'}
 */
export function saveLanguage(lang) {
  const resolved = resolveLangKey(lang);
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(STORAGE_LANG_KEY, resolved);
    }
  } catch {
    // storage non disponibile
  }
  return resolved;
}
