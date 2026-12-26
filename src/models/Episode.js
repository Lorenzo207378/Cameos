import { DEFAULT_LANGUAGE_KEY } from '../utils/language/languages.js';
import { Cameo } from './Cameo.js';
import { Trailer } from './Trailer.js';
import { IMAGE_PLACEHOLDERS, resolveImageUrl } from './utils/modelUtils.js';
import { formatRuntime } from '../utils/formatters/itemFormatters.js';
import { dedupeCast, selectCrewByRole } from '../utils/formatters/personFormatters.js';

/**
 * Episode
 * Domain model representing a single TV series episode in the active request language.
 */
export class Episode {
  /** @type {string|null} */
  airDate;
  /** @type {string} */
  name;
  /** @type {string} */
  seriesName;
  /** @type {string} */
  overview;
  /** @type {string|null} */
  stillUrl;

  /**
   * @param {Object} [data={}]
   * @param {number|string|null} [data.id]
   * @param {import('./MediaStats.js').MediaStats|null} [data.stats]
   * @param {import('./Review.js').Review[]|null} [data.reviews]
   * @param {number|string|null} [data.seriesId]
   * @param {number|string|null} [data.show_id]
   * @param {string|null} [data.seriesName]
   * @param {number|string|null} [data.seasonNumber]
   * @param {number|null} [data.season_number]
   * @param {number|null} [data.episodeNumber]
   * @param {number|null} [data.episode_number]
   * @param {string|null} [data.name]
   * @param {string|null} [data.overview]
   * @param {string|null} [data.airDate]
   * @param {string|null} [data.air_date]
   * @param {number|null} [data.runtime]
   * @param {string|null} [data.stillUrl]
   * @param {string|null} [data.still_path]
   * @param {number|null} [data.voteAverage]
   * @param {number|null} [data.vote_average]
   * @param {number|null} [data.voteCount]
   * @param {number|null} [data.vote_count]
   * @param {Array<Object>} [data.crew]
   * @param {Array<Object>} [data.cast]
   * @param {Array<Object>} [data.guestStars]
   * @param {Array<Object>} [data.guest_stars]
   * @param {Array<Object>} [data.cameos]
   * @param {Object} [data.credits]
   * @param {Array<Object>|Object} [data.trailers]
   * @param {Array<Object>|{ results?: Array<Object> }} [data.videos]
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.mediaType = 'episode';
    if (data.stats !== undefined) this.stats = data.stats;
    if (data.reviews !== undefined) this.reviews = data.reviews;
    this.seriesId = data.seriesId || data.show_id || null;
    this.seasonNumber = data.seasonNumber ?? data.season_number ?? null;
    this.episodeNumber = data.episodeNumber ?? data.episode_number ?? null;

    this.seriesName = String(data.seriesName || '');
    this.name = String(data.name || '');
    this.overview = String(data.overview || '');
    this.airDate = data.airDate || data.air_date || null;
    this.runtime = data.runtime ?? null;
    this.stillUrl = (typeof data.stillUrl === 'string' && data.stillUrl) || (data.still_path ? `https://image.tmdb.org/t/p/w300${data.still_path}` : null);
    this.voteAverage = Number(data.voteAverage ?? data.vote_average) || 0;
    this.voteCount = Number(data.voteCount ?? data.vote_count) || 0;
    this.crew = data.crew || data.credits?.crew || [];
    this.guestStars = data.guestStars || data.guest_stars || data.credits?.guest_stars || [];
    this.cameos = (data.cameos || []).map((c) => (c instanceof Cameo ? c : new Cameo(c)));

    const regularCast = data.cast || data.credits?.cast || [];
    const validCast = [...regularCast, ...this.guestStars].filter((actor) => Boolean(actor?.id));
    this.cast = dedupeCast(validCast);
    this.trailers = Trailer.fromVideos(data.trailers || data.videos);
  }

  /** @param {string} [size='w300'] @returns {string} */
  getStillUrl(size = 'w300') {
    return resolveImageUrl(this.stillUrl, IMAGE_PLACEHOLDERS.STILL, size);
  }

  /** @returns {string} */
  getPosterUrl() {
    return this.getStillUrl();
  }

  /** @param {string} [lang] @returns {string|null} */
  getRuntime(lang = undefined) {
    return formatRuntime(this.runtime, lang);
  }

  /** @returns {Array<Object>} */
  getDirectors() {
    return selectCrewByRole(this.crew, 'detail.directing');
  }

  /** @returns {Array<Object>} */
  getWriters() {
    return selectCrewByRole(this.crew, 'detail.writing');
  }

  /** @param {string} [lang='it'] @returns {Array<import('./Trailer.js').Trailer>} */
  getTrailersByPlatform(lang = DEFAULT_LANGUAGE_KEY) {
    return Trailer.selectByPlatform(this.trailers, lang);
  }
}
