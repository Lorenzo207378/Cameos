import { isExcludedMedia } from '../../utils/media/mediaLabels.js';
import { isMediaUpcoming, normalizeMediaMetrics } from '../../models/utils/modelUtils.js';
import { getCrewRoleKeys, mergeCastEntry } from '../../utils/formatters/personFormatters.js';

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

function mediaKey(item, id = item.id) {
  return `${item.mediaType || item.media_type || 'movie'}:${Number(id)}`;
}

/**
 * Keep acting cameos separate while preserving creative credits for the same media.
 * @param {{ cast?: Array<any>, crew?: Array<any> }} credits
 * @param {Array<any>} cameos
 * @param {'cast'|'crew'} mode
 * @returns {Array<any>}
 */
export function selectPersonCredits({ cast = [], crew = [] }, cameos, mode) {
  if (mode !== 'crew') {
    const cameoKeys = new Set(cameos.map((cameo) => mediaKey(cameo, cameo.mediaId)));
    /** @type {Map<string, any>} */
    const actingCredits = new Map();
    for (const credit of cast) {
      if (isExcludedMedia(credit)) continue;
      const key = mediaKey(credit);
      if (cameoKeys.has(key)) continue;
      const existing = actingCredits.get(key);
      actingCredits.set(key, existing ? mergeCastEntry(existing, credit) : credit);
    }
    return [...actingCredits.values()];
  }

  const credits = new Map();
  for (const credit of crew) {
    if (isExcludedMedia(credit)) continue;
    const roleKeys = getCrewRoleKeys(credit);
    if (!roleKeys.length) continue;
    const key = mediaKey(credit);
    const existing = credits.get(key);
    const count = Number(credit.episodeCount ?? credit.episode_count) || 0;
    const roleCounts = { ...(existing?.creditRoleCounts || {}) };
    for (const roleKey of roleKeys) {
      if (count > 0) roleCounts[roleKey] = Math.max(roleCounts[roleKey] || 0, count);
    }
    const mergedRoleKeys = existing
      ? [...new Set([...existing.creditRoleKeys, ...roleKeys])]
      : roleKeys;
    const positiveCounts = Object.values(roleCounts).filter((n) => n > 0);
    const hasDistinctRoleCounts = mergedRoleKeys.length > 1 && new Set(positiveCounts).size > 1;
    const mergedEpisodeCount = !hasDistinctRoleCounts && positiveCounts.length > 0
      ? Math.max(...positiveCounts)
      : undefined;
    credits.set(key, {
      ...(existing || credit),
      creditRoleKeys: mergedRoleKeys,
      ...(Object.keys(roleCounts).length ? { creditRoleCounts: roleCounts } : {}),
      episodeCount: mergedEpisodeCount,
      episode_count: mergedEpisodeCount
    });
  }
  return [...credits.values()];
}
