import { translate } from '../language/translations.js';

export const MEDIA_TYPES = Object.freeze(['movie', 'tv', 'season', 'episode']);

const GENRE_KEY_MAP = Object.freeze({
  28: 'action',
  12: 'adventure',
  16: 'animation',
  35: 'comedy',
  80: 'crime',
  99: 'documentary',
  18: 'drama',
  10751: 'family',
  14: 'fantasy',
  36: 'history',
  27: 'horror',
  10402: 'music',
  9648: 'mystery',
  10749: 'romance',
  878: 'sciFi',
  10770: 'tvMovie',
  53: 'thriller',
  10752: 'war',
  37: 'western',
  10759: 'actionAdventure',
  10762: 'kids',
  10763: 'news',
  10764: 'reality',
  10765: 'sciFiFantasy',
  10766: 'soap',
  10767: 'talk',
  10768: 'warPolitics'
});

const STATUS_KEY_MAP = Object.freeze({
  released: 'released',
  rilasciato: 'released',
  'returning series': 'returningSeries',
  'in corso': 'returningSeries',
  ended: 'ended',
  conclusa: 'ended',
  pilot: 'pilot',
  pilota: 'pilot',
  'in production': 'inProduction',
  'in produzione': 'inProduction',
  'post production': 'postProduction',
  'post-production': 'postProduction',
  'post-produzione': 'postProduction',
  planned: 'planned',
  pianificato: 'planned',
  canceled: 'canceled',
  cancelled: 'canceled',
  cancellato: 'canceled'
});

/**
 * Translate a TMDb media status string into the active (or requested) language.
 * @param {string|null|undefined} status
 * @param {string} [lang]
 * @param {string} [fallbackKey='status.unknown']
 * @returns {string}
 */
export function formatStatusLabel(status, lang = undefined, fallbackKey = 'status.unknown') {
  const raw = String(status || '').trim();
  if (!raw) return translate(fallbackKey, lang);
  const key = STATUS_KEY_MAP[raw.toLowerCase()];
  return key ? translate(`status.${key}`, lang) : raw;
}

/**
 * @param {Array<Object>} genres
 * @param {string} [lang]
 * @returns {Array<Object>}
 */
export function getLocalizedGenres(genres, lang = undefined) {
  return genres.map((genre) => {
    const key = GENRE_KEY_MAP[genre?.id];
    const name = key ? translate(`categories.${key}`, lang) : genre?.name || '';
    return { ...genre, name };
  });
}

/**
 * Excluded genre IDs on TMDb (Documentaries, Talk Shows, Reality Shows, News)
 * Strips non-narrative content (making-of, retrospectives, talk/reality/news) to keep scripted fiction.
 */
export const TALK_SHOW_GENRE_ID = 10767;
export const EXCLUDED_MOVIE_GENRE_IDS = Object.freeze([99]);
export const EXCLUDED_TV_GENRE_IDS = Object.freeze([99, TALK_SHOW_GENRE_ID, 10764, 10763]);

const EXCLUDED_GENRES = Object.freeze(new Set([...EXCLUDED_MOVIE_GENRE_IDS, ...EXCLUDED_TV_GENRE_IDS]));

/**
 * Normalizes an allow-list of genre IDs (number, comma-separated string, or array) into a numeric Set.
 * @param {number|string|Array<number|string>|undefined} allowGenres
 * @returns {Set<number>|null}
 */
function toGenreIdSet(allowGenres) {
  if (allowGenres === undefined || allowGenres === null || allowGenres === '') return null;
  const list = Array.isArray(allowGenres) ? allowGenres : String(allowGenres).split(',');
  const ids = list.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0);
  return ids.length > 0 ? new Set(ids) : null;
}

/**
 * Builds the comma-separated `without_genres` TMDB query parameter for a media type,
 * automatically omitting any genre IDs explicitly requested in `allowGenres`.
 * @param {'movie'|'tv'} mediaType
 * @param {number|string|Array<number|string>} [allowGenres]
 * @returns {string}
 */
export function getExcludedGenresParam(mediaType, allowGenres = undefined) {
  const baseIds = mediaType === 'movie' ? EXCLUDED_MOVIE_GENRE_IDS : EXCLUDED_TV_GENRE_IDS;
  const allowed = toGenreIdSet(allowGenres);
  return (allowed ? baseIds.filter((id) => !allowed.has(id)) : baseIds).join(',');
}

const NON_NARRATIVE_TITLE_REGEX = /(\boscars?\b|\bemmys?\b|\bgolden globes?\b|\bgrammys?\b|\bacademy awards?\b|\bfilm festival\b|\bcritics choice|\bteen choice|\bmtv movie|\bceremony\b)/i;
const NON_NARRATIVE_ROLE_REGEX = /(archive footage|repertorio|self\s*-\s*(guest|panelist|host|presenter))/i;

/** TMDb explicitly marks standalone video content with this boolean, independent of title or language. */
export function isVideoMedia(item) {
  return item?.video === true;
}

/**
 * Checks whether a media item belongs to an excluded genre (documentary, talk, reality, news)
 * or non-narrative appearances (archive footage, award ceremonies, talk show guest/panelist).
 * Also excludes entries explicitly marked as video content by TMDb.
 * @param {Object} item
 * @param {number|string|Array<number|string>} [allowGenres]
 * @returns {boolean}
 */
export function isExcludedMedia(item, allowGenres = undefined) {
  if (!item) return false;
  if (isVideoMedia(item)) return true;
  const allowed = toGenreIdSet(allowGenres);
  const isExcludedGenreId = (id) => {
    const numericId = Number(id);
    return EXCLUDED_GENRES.has(numericId) && !(allowed && allowed.has(numericId));
  };

  for (const genreIds of [item.genreIds, item.genre_ids]) {
    if (Array.isArray(genreIds) && genreIds.some(isExcludedGenreId)) {
      return true;
    }
  }
  const genres = item.genres;
  if (Array.isArray(genres) && genres.some((g) => isExcludedGenreId(g?.id))) {
    return true;
  }

  const role = item.character || item.role || '';
  if (NON_NARRATIVE_ROLE_REGEX.test(role)) {
    return true;
  }

  const title = item.mediaTitle || item.title || item.name || '';
  return NON_NARRATIVE_TITLE_REGEX.test(title);
}

/**
 * Filter a list of media references, domain models, or `{ media, review }` entries by media type.
 * @template T
 * @param {Array<T>} items
 * @param {'all'|'movie'|'tv'|'season'|'episode'} filter
 * @returns {Array<T>}
 */
export function filterByMediaType(items, filter) {
  if (!Array.isArray(items) || filter === 'all') return Array.isArray(items) ? items : [];
  return items.filter((item) => {
    if (!item) return false;
    const entry = /** @type {any} */ (item);
    return (entry.review?.mediaType || entry.media?.mediaType || entry.mediaType || 'movie') === filter;
  });
}
