const MEDIA_TYPES = Object.freeze(['movie', 'tv', 'season', 'episode']);

/**
 * Parse a strict integer value (>= `min`), rejecting booleans, nullish values,
 * blank strings, non-integers, and out-of-range numbers while accepting decimal route strings.
 * @param {*} value
 * @param {number} min
 * @returns {number|null}
 */
export function parseMediaInteger(value, min) {
  const num = typeof value === 'string' && /^\d+$/.test(value.trim()) ? Number(value) : value;
  return Number.isSafeInteger(num) && num >= min ? num : null;
}

/**
 * Build a stable media identity key combining media type and numeric TMDB ID.
 * Target keys: `movie:299534`, `tv:1418`, `season:1418:3`, `episode:1418:3:16`.
 * @param {string} mediaType
 * @param {number|string} mediaId
 * @param {number|string|null} [seasonNumber=null]
 * @param {number|string|null} [episodeNumber=null]
 * @returns {string}
 */
export function mediaKey(mediaType, mediaId, seasonNumber = null, episodeNumber = null) {
  return buildMediaReference(mediaType, mediaId, seasonNumber, episodeNumber).targetKey;
}

/**
 * Build the canonical reference of a media target.
 * `id` mirrors `targetKey` so a reference can be used directly as a lightweight record ID.
 * @param {string} mediaType
 * @param {*} mediaId - Positive TMDB ID of the movie, or of the parent series for season/episode
 * @param {*} [seasonNumber=null]
 * @param {*} [episodeNumber=null]
 * @returns {{ targetKey: string, id: string, mediaType: string, mediaId: number, seasonNumber: number|null, episodeNumber: number|null }}
 */
function buildMediaReference(mediaType, mediaId, seasonNumber = null, episodeNumber = null) {
  if (!MEDIA_TYPES.includes(mediaType)) {
    throw new Error(`Unsupported media type "${String(mediaType)}"`);
  }
  const id = parseMediaInteger(mediaId, 1);
  if (id === null) {
    throw new Error(`Media reference of type "${mediaType}" requires a valid positive mediaId`);
  }

  const hasSeason = mediaType === 'season' || mediaType === 'episode';
  const hasEpisode = mediaType === 'episode';
  const season = hasSeason ? parseMediaInteger(seasonNumber, 0) : null;
  const episode = hasEpisode ? parseMediaInteger(episodeNumber, 0) : null;
  if ((hasSeason && season === null) || (hasEpisode && episode === null)) {
    throw new Error(`Media reference "${mediaType}:${id}" requires valid season/episode numbers`);
  }

  const targetKey = [mediaType, id, season, episode].filter(part => part !== null).join(':');
  return { targetKey, id: targetKey, mediaType, mediaId: id, seasonNumber: season, episodeNumber: episode };
}

/**
 * Parse a canonical targetKey string (`movie:550`, `tv:1418`, `season:1418:3`, `episode:1418:3:16`).
 * @param {string} key
 * @returns {{ targetKey: string, id: string, mediaType: string, mediaId: number, seasonNumber: number|null, episodeNumber: number|null }}
 */
function parseTargetKey(key) {
  const parts = key.trim().split(':');
  const [mediaType, mediaId, season, episode] = parts;
  const expectedParts = mediaType === 'episode' ? 4 : (mediaType === 'season' ? 3 : 2);
  if (!MEDIA_TYPES.includes(mediaType) || parts.length !== expectedParts) {
    throw new Error(`Invalid media targetKey "${key}"`);
  }
  return buildMediaReference(mediaType, mediaId, season, episode);
}

/**
 * Normalize a media input into its canonical reference.
 * Accepted inputs:
 * - targetKey string (`movie:550`, `tv:1418`, `season:1418:3`, `episode:1418:3:16`)
 * - reference/review/stats object with `targetKey`
 * - Movie/Series (`{ mediaType, id }`), Season/Episode (`{ mediaType, seriesId, seasonNumber, episodeNumber }`),
 *   or typed reference (`{ mediaType, mediaId, seasonNumber?, episodeNumber? }`)
 * @param {Object|string} input
 * @returns {{ targetKey: string, id: string, mediaType: string, mediaId: number, seasonNumber: number|null, episodeNumber: number|null }}
 */
export function normalizeMediaReference(input) {
  if (typeof input === 'string') {
    return parseTargetKey(input);
  }
  if (!input || typeof input !== 'object') {
    throw new Error('Media reference input must be a targetKey string or media object');
  }
  if (typeof input.targetKey === 'string' && input.targetKey) {
    return parseTargetKey(input.targetKey);
  }

  const mediaType = input.mediaType;
  const isSeriesChild = mediaType === 'season' || mediaType === 'episode';
  const mediaId = isSeriesChild ? (input.seriesId ?? input.mediaId) : (input.mediaId ?? input.id);
  return buildMediaReference(mediaType, mediaId, input.seasonNumber, input.episodeNumber);
}

/**
 * Stable key shared by list pagination and rendered media cards.
 * @param {{ targetKey?: string, mediaType?: string }} item
 * @returns {string}
 */
export function getMediaTargetKey(item) {
  return item.targetKey ?? normalizeMediaReference(item).targetKey;
}

/**
 * Check whether two media inputs point to the same logical target (compares canonical `targetKey`).
 * Inputs that cannot be normalized never match.
 * @param {*} entry
 * @param {*} target
 * @returns {boolean}
 */
export function isSameMediaTarget(entry, target) {
  try {
    return normalizeMediaReference(entry).targetKey === normalizeMediaReference(target).targetKey;
  } catch {
    return false;
  }
}

/**
 * Normalize TMDb ratings and popularity shared by movies, series, episodes and filmography credits.
 * @param {Object} data
 * @param {number|null} [data.voteAverage]
 * @param {number|null} [data.vote_average]
 * @param {number|null} [data.voteCount]
 * @param {number|null} [data.vote_count]
 * @param {number|null} [data.popularity]
 * @returns {{voteAverage: number, voteCount: number, popularity: number}}
 */
export function normalizeMediaMetrics(data) {
  return {
    voteAverage: Number(data.voteAverage ?? data.vote_average) || 0,
    voteCount: Number(data.voteCount ?? data.vote_count) || 0,
    popularity: Number(data.popularity) || 0
  };
}

/**
 * Checks whether a media item (Movie or Series) is upcoming:
 * either has an upcoming season whose air date is today or in the future (or TBD),
 * or its release/first air date is strictly in the future and status is not released.
 * @param {Object} media
 * @param {Object|null} [media.upcomingSeason]
 * @param {string|null} [media.releaseDate]
 * @param {string|null} [media.release_date]
 * @param {string|null} [media.firstAirDate]
 * @param {string|null} [media.first_air_date]
 * @param {string} [media.status]
 * @param {number} [media.voteCount]
 * @param {number} [media.vote_count]
 * @param {string} [today]
 * @returns {boolean}
 */
export function isMediaUpcoming(media, today) {
  if (!media) return false;
  const todayStr = typeof today === 'string' && /^\d{4}-\d{2}-\d{2}/.test(today)
    ? today.slice(0, 10)
    : new Date().toISOString().slice(0, 10);
  const upcomingSeason = media.upcomingSeason;
  if (upcomingSeason) {
    const seasonAirDate = String(upcomingSeason.airDate || upcomingSeason.air_date || '').trim();
    if (!/^\d{4}-\d{2}-\d{2}/.test(seasonAirDate) || seasonAirDate.slice(0, 10) >= todayStr) {
      return true;
    }
  }
  const release = String(media.releaseDate || media.release_date || media.firstAirDate || media.first_air_date || '').trim();
  const hasFullDate = /^\d{4}-\d{2}-\d{2}/.test(release);
  const isFutureDate = (hasFullDate && release.slice(0, 10) > todayStr)
    || (/^\d{4}$/.test(release) && release > todayStr.slice(0, 4));

  const status = String(media.status || '').toLowerCase().trim();
  const isReleased = status.includes('releas') || status.includes('rilascia');

  const voteCount = Number(media.voteCount ?? media.vote_count) || 0;
  const isUnreleasedAnnounced = !release && voteCount === 0 && !isReleased;

  return (isFutureDate || isUnreleasedAnnounced) && !isReleased;
}
