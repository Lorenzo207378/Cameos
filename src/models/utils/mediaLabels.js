import { resolveLangKey } from '../../utils/language/languages.js';
import { translate } from '../../utils/language/translations.js';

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

export const STATUS_KEY_MAP = Object.freeze({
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
 * @param {Array<Object>} genres
 * @param {string} [lang]
 * @returns {Array<Object>}
 */
export function getLocalizedGenres(genres, lang = undefined) {
  const language = resolveLangKey(lang);
  return genres.map((genre) => {
    const key = GENRE_KEY_MAP[genre?.id];
    const name = key ? translate(`categories.${key}`, language) : genre?.name || '';
    return { ...genre, name };
  });
}

/**
 * Excluded genre IDs on TMDb (Documentaries, Talk Shows, Reality Shows, News)
 * Strips non-narrative content (making-of, retrospectives, talk/reality/news) to keep scripted fiction.
 */
export const TALK_SHOW_GENRE_ID = 10767;
export const EXCLUDED_MOVIE_GENRES_PARAM = '99';
export const EXCLUDED_TV_GENRES_PARAM = '99,10767,10764,10763';
export const EXCLUDED_TV_WITH_TALK_GENRES_PARAM = '99,10764,10763';

const EXCLUDED_GENRES = Object.freeze(new Set([
  99,    // Documentary (Film & TV)
  TALK_SHOW_GENRE_ID, // Talk Show (TV)
  10764, // Reality (TV)
  10763  // News (TV)
]));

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
 * @returns {boolean}
 */
export function isExcludedMedia(item) {
  if (!item) return false;
  if (isVideoMedia(item)) return true;
  for (const genreIds of [item.genreIds, item.genre_ids]) {
    if (Array.isArray(genreIds) && genreIds.some((id) => EXCLUDED_GENRES.has(Number(id)))) {
      return true;
    }
  }
  const genres = item.genres;
  if (Array.isArray(genres) && genres.some((g) => EXCLUDED_GENRES.has(Number(g?.id)))) {
    return true;
  }

  const role = item.character || item.role || '';
  if (NON_NARRATIVE_ROLE_REGEX.test(role)) {
    return true;
  }

  const title = item.mediaTitle || item.title || item.name || '';
  return NON_NARRATIVE_TITLE_REGEX.test(title);
}
