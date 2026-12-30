import { isExcludedMedia } from './mediaLabels.js';
import { isMediaUpcoming, mediaKey, normalizeMediaMetrics } from './mediaReference.js';
import { normalizeImageUrl } from '../dom/imageUtils.js';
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
    posterUrl: normalizeImageUrl(item.posterUrl, item.poster_path, 'w500'),
    upcoming: isMediaUpcoming(item)
  };
}

/**
 * Deduplicate acting credits per media while excluding entries already classified as cameos.
 * @param {Array<Record<string, any>>} cast
 * @param {Array<import('../../models/Cameo.js').Cameo>} cameos
 * @returns {Array<Record<string, any>>}
 */
function selectActingCredits(cast, cameos) {
  const cameoKeys = new Set(cameos.map((cameo) => mediaKey(cameo.mediaType, cameo.mediaId)));
  /** @type {Map<string, Record<string, any>>} */
  const actingCredits = new Map();

  for (const credit of cast) {
    const key = mediaKey(credit.mediaType, credit.id);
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

    const key = mediaKey(credit.mediaType, credit.id);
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
    const counts = Object.values(roleCounts);
    const mergedEpisodeCount = new Set(counts).size === 1 ? counts[0] : undefined;

    creativeCredits.set(key, {
      ...(existing || credit),
      creditRoleKeys: mergedRoleKeys,
      ...(counts.length ? { creditRoleCounts: roleCounts } : {}),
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
