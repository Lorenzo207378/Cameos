const SEARCH_FILTERS = Object.freeze(['all', 'title', 'actor', 'director']);

/**
 * Normalizza query testuale e filtro di ricerca dalla URL o dalla barra di ricerca.
 * @param {string} [query='']
 * @param {string} [filter='all']
 * @returns {{ query: string, filter: string }}
 */
export function normalizeSearchRequest(query = '', filter = 'all') {
  return {
    query: String(query ?? '').trim(),
    filter: SEARCH_FILTERS.includes(filter) ? filter : 'all'
  };
}

/**
 * Normalizza un testo per confronti case-insensitive e senza accenti/punteggiatura.
 * @param {string} [value='']
 * @returns {string}
 */
export function normalizeSearchText(value = '') {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
