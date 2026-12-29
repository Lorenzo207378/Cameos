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
 * @param {string|null|undefined} [value='']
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

/**
 * Filter and rank items using normalized multi-token matching (`exact > prefix > substring`).
 * Optional `getExactValue` matches the trimmed query verbatim at rank 0 (e.g. exact user UID).
 * @template T
 * @param {Array<T>} items
 * @param {string} query
 * @param {(item: T) => Array<string|null|undefined>} getFields
 * @param {(item: T) => string|null|undefined} [getExactValue]
 * @returns {Array<T>}
 */
export function filterAndRankByQuery(items, query, getFields, getExactValue = undefined) {
  const trimmed = String(query ?? '').trim();
  if (!trimmed) return items;

  const normalizedQuery = normalizeSearchText(trimmed);
  const tokens = normalizedQuery ? normalizedQuery.split(' ') : [];
  /** @type {Array<{ item: T, rank: number, label: string }>} */
  const matched = [];

  for (const item of items) {
    const fields = getFields(item).map((field) => normalizeSearchText(field)).filter(Boolean);
    if (getExactValue && getExactValue(item) === trimmed) {
      matched.push({ item, rank: 0, label: fields[0] || '' });
      continue;
    }
    if (!tokens.length) continue;

    let bestRank = Infinity;
    for (const field of fields) {
      if (field === normalizedQuery) bestRank = Math.min(bestRank, 0);
      else if (field.startsWith(normalizedQuery)) bestRank = Math.min(bestRank, 1);
      else if (tokens.every((token) => field.includes(token))) bestRank = Math.min(bestRank, 2);
    }

    if (bestRank < Infinity) {
      matched.push({ item, rank: bestRank, label: fields[0] || '' });
    }
  }

  return matched
    .sort((a, b) => a.rank - b.rank || a.label.localeCompare(b.label))
    .map((entry) => entry.item);
}
