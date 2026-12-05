/**
 * @typedef {Object} MediaSearchParams
 * @property {'title'|'genre'} [searchBy='title']
 * @property {string} [query] Title or localized genre name.
 * @property {number|string} [genreId] Genre ID or comma/pipe-separated genre IDs.
 * @property {number} [page=1]
 * @property {string} [language]
 * @property {boolean} [force=false]
 */

/**
 * Verifica che una stringa contenga uno o piu' ID interi separati da `,` o `|`.
 * @param {string} value
 * @returns {boolean}
 */
function isNumericIdList(value) {
  if (typeof value !== 'string' || !value) return false;
  return value.split(/[,|]/).every((part) => /^\d+$/.test(part));
}

/**
 * Normalizza e valida il contratto di ricerca media (`title` o `genre`) prima di rete/cache.
 * @param {MediaSearchParams} [params={}]
 */
export function normalizeMediaSearch({
  searchBy = 'title',
  query = '',
  genreId = undefined,
  page = 1,
  language = undefined
} = {}) {
  if (searchBy !== 'title' && searchBy !== 'genre') {
    throw new Error(`Unsupported search criterion: ${searchBy}`);
  }
  const normalizedPage = Number(page);
  if (!Number.isInteger(normalizedPage) || normalizedPage < 1) throw new Error('page must be a positive integer');
  const normalizedQuery = String(query ?? '').trim();

  // Per ricerche per genere accetta `genreId` numerico (singolo o lista `,`/`|`) oppure nome localizzato in `query`.
  let normalizedGenreId = '';
  if (searchBy === 'genre') {
    normalizedGenreId = genreId === null || genreId === undefined ? '' : String(genreId).trim();
    if (!normalizedGenreId && !normalizedQuery) throw new Error('genreId or query is required');
    if (normalizedGenreId && (!isNumericIdList(normalizedGenreId) || normalizedGenreId.split(/[,|]/).some((id) => Number(id) <= 0))) {
      throw new Error('Invalid genreId');
    }
  }

  return {
    searchBy,
    query: normalizedQuery,
    page: normalizedPage,
    language,
    ...(searchBy === 'genre' && normalizedGenreId ? { genreId: normalizedGenreId } : {})
  };
}

export function emptySearchPage(page = 1) {
  return { page, results: [], total_pages: 0, total_results: 0 };
}

const SEARCH_FILTERS = Object.freeze(['all', 'title', 'actor', 'director', 'genre']);
export const MAX_GENRE_MATCHES = 4;
const MAX_GENRE_DISTANCE = 2;
export const MAX_SEARCH_PAGE_BATCH = 3;

export function normalizeSearchRequest(query = '', filter = 'all') {
  return { query: String(query).trim(), filter: SEARCH_FILTERS.includes(filter) ? filter : 'all' };
}

function normalizePattern(value) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Edit distance to the best matching substring, so partial genre names remain useful. */
function patternDistance(query, name) {
  let previous = Array(name.length + 1).fill(0);
  for (let row = 1; row <= query.length; row++) {
    const current = [row];
    for (let column = 1; column <= name.length; column++) {
      current[column] = Math.min(current[column - 1] + 1, previous[column] + 1,
        previous[column - 1] + (query[row - 1] === name[column - 1] ? 0 : 1));
    }
    previous = current;
  }
  return Math.min(...previous);
}

/** Match only close localized genres; combine the movie/TV entries for the same genre ID. */
export function matchSearchGenres(query, genres) {
  const pattern = normalizePattern(query);
  if (pattern.length < 2) return [];
  const maxDistance = Math.min(MAX_GENRE_DISTANCE, Math.floor(pattern.length / 4));
  const matches = new Map();
  for (const genre of genres) {
    const name = normalizePattern(genre.name);
    const distance = patternDistance(pattern, name);
    if (distance > maxDistance) continue;
    const existing = matches.get(genre.id);
    matches.set(genre.id, existing
      ? { ...existing, mediaTypes: [...new Set([...existing.mediaTypes, genre.mediaType])] }
      : { id: genre.id, name: genre.name, distance, mediaTypes: [genre.mediaType] });
  }
  return [...matches.values()].sort((a, b) => a.distance - b.distance || a.name.localeCompare(b.name))
    .slice(0, MAX_GENRE_MATCHES);
}
