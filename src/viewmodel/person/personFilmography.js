import { isExcludedMedia } from '../../models/utils/mediaLabels.js';
import { isMediaUpcoming, normalizeMediaMetrics } from '../../models/utils/modelUtils.js';

/**
 * Proietta un credito di filmografia nel formato normalizzato consumato da ViewModel e card.
 * @param {Record<string, any>} item
 * @param {'movie'|'tv'} mediaType
 * @returns {Record<string, any>}
 */
function mapFilmographyCredit(item, mediaType) {
  const isMovie = mediaType === 'movie';
  const releaseDate = item.releaseDate || item.release_date || null;
  const firstAirDate = item.firstAirDate || (isMovie ? releaseDate : item.first_air_date) || null;

  return {
    ...item,
    ...normalizeMediaMetrics(item),
    mediaType,
    releaseDate,
    firstAirDate,
    posterUrl: item.posterUrl || null,
    upcoming: isMediaUpcoming(item)
  };
}

/**
 * Deriva e ordina in memoria la filmografia (cast e crew) dal modello `Person` gia' caricato,
 * escludendo media non narrativi (documentari, talk show, reality, news) e mantenendo le serie
 * prima dei film a parita' di ordinamento.
 * @param {import('../../models/Person.js').Person|null|undefined} profile
 * @param {Object} [options={}]
 * @param {'all'|'movie'|'tv'} [options.mediaType='all']
 * @param {'popularity'|'date'} [options.sortBy='popularity']
 * @returns {{ profile: import('../../models/Person.js').Person|null, cast: Array<Record<string, any>>, crew: Array<Record<string, any>> }}
 */
export function buildPersonFilmography(profile, { mediaType = 'all', sortBy = 'popularity' } = {}) {
  if (!profile) {
    return { profile: null, cast: [], crew: [] };
  }

  /** @type {Array<Record<string, any>>} */
  const cast = [];
  /** @type {Array<Record<string, any>>} */
  const crew = [];

  /** @type {Array<['tv'|'movie', { cast?: Array<Record<string, any>>, crew?: Array<Record<string, any>> }|null|undefined]>} */
  const sources = [
    ['tv', profile.tvCredits],
    ['movie', profile.movieCredits]
  ];

  for (const [type, credits] of sources) {
    if (mediaType !== 'all' && mediaType !== type) continue;
    for (const item of credits?.cast || []) {
      if (!isExcludedMedia(item)) cast.push(mapFilmographyCredit(item, type));
    }
    for (const item of credits?.crew || []) {
      if (!isExcludedMedia(item)) crew.push(mapFilmographyCredit(item, type));
    }
  }

  const comparator = sortBy === 'date'
    ? (a, b) => (b.firstAirDate || b.releaseDate || '').localeCompare(a.firstAirDate || a.releaseDate || '')
    : (a, b) => (b.popularity || 0) - (a.popularity || 0);

  cast.sort(comparator);
  crew.sort(comparator);

  return { profile, cast, crew };
}
