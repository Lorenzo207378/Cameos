import { isExcludedMedia } from './mediaLabels.js';
import { isMediaUpcoming, normalizeMediaMetrics } from '../../models/utils/modelUtils.js';
import { getCrewRoleKeys, mergeCastEntry } from '../formatters/personFormatters.js';
import { extractAllActorCareerCameos } from './cameoClassification.js';

/**
 * Project a raw TMDB filmography credit into the normalized shape consumed by ViewModels and cards.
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
 * Build a stable media identity key combining media type and numeric TMDB ID.
 * @param {Record<string, any>} item
 * @param {number|string} [id=item.id]
 * @returns {string}
 */
function mediaKey(item, id = item.id) {
  return `${item.mediaType}:${Number(id)}`;
}

/**
 * Deduplicate acting credits per media while excluding entries already classified as cameos.
 * @param {Array<Record<string, any>>} cast
 * @param {Array<import('../../models/Cameo.js').Cameo>} cameos
 * @returns {Array<Record<string, any>>}
 */
function selectActingCredits(cast, cameos) {
  const cameoKeys = new Set(cameos.map((cameo) => mediaKey(cameo, cameo.mediaId)));
  /** @type {Map<string, Record<string, any>>} */
  const actingCredits = new Map();

  for (const credit of cast) {
    const key = mediaKey(credit);
    if (cameoKeys.has(key)) continue;
    const existing = actingCredits.get(key);
    actingCredits.set(key, existing ? mergeCastEntry(existing, credit) : credit);
  }

  return [...actingCredits.values()];
}

/**
 * Keep creative credits (directing, writing, creation) and merge repeated jobs per media,
 * preserving them even when the person also appears as a cameo in the same work.
 * @param {Array<Record<string, any>>} crew
 * @returns {Array<Record<string, any>>}
 */
function selectCreativeCredits(crew) {
  /** @type {Map<string, Record<string, any>>} */
  const creativeCredits = new Map();

  for (const credit of crew) {
    const roleKeys = getCrewRoleKeys(credit);
    if (!roleKeys.length) continue;

    const key = mediaKey(credit);
    const existing = creativeCredits.get(key);
    const count = Number(credit.episodeCount ?? credit.episode_count) || 0;
    /** @type {Record<string, number>} */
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

    creativeCredits.set(key, {
      ...(existing || credit),
      creditRoleKeys: mergedRoleKeys,
      ...(Object.keys(roleCounts).length ? { creditRoleCounts: roleCounts } : {}),
      episodeCount: mergedEpisodeCount
    });
  }

  return [...creativeCredits.values()];
}

/**
 * Derive career cameos, acting credits and creative credits in memory from a hydrated `Person` model.
 * Filters non-narrative media once (documentaries, talk shows, reality, news, videos), sorts by
 * descending popularity (TV before movies on ties), excludes cameos from acting credits, and keeps
 * creative credits even when they overlap with a cameo.
 * @param {import('../../models/Person.js').Person|null|undefined} person
 * @returns {{ cameos: Array<import('../../models/Cameo.js').Cameo>, credits: Array<Record<string, any>>, creativeCredits: Array<Record<string, any>> }}
 */
export function buildPersonFilmography(person) {
  if (!person) {
    return { cameos: [], credits: [], creativeCredits: [] };
  }

  /** @type {Array<Record<string, any>>} */
  const cast = [];
  /** @type {Array<Record<string, any>>} */
  const crew = [];

  /** @type {Array<['tv'|'movie', { cast?: Array<Record<string, any>>, crew?: Array<Record<string, any>> }|null|undefined]>} */
  const sources = [
    ['tv', person.tvCredits],
    ['movie', person.movieCredits]
  ];

  for (const [type, source] of sources) {
    for (const item of source?.cast || []) {
      if (!isExcludedMedia(item)) cast.push(mapFilmographyCredit(item, type));
    }
    for (const item of source?.crew || []) {
      if (!isExcludedMedia(item)) crew.push(mapFilmographyCredit(item, type));
    }
  }

  const byPopularity = (a, b) => (b.popularity || 0) - (a.popularity || 0);
  cast.sort(byPopularity);
  crew.sort(byPopularity);

  const cameos = extractAllActorCareerCameos(person);
  return {
    cameos,
    credits: selectActingCredits(cast, cameos),
    creativeCredits: selectCreativeCredits(crew)
  };
}
