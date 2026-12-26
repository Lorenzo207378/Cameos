import { DEFAULT_LANGUAGE_KEY } from '../utils/language/languages.js';
import { Episode } from './Episode.js';
import { Cameo } from './Cameo.js';
import { Trailer } from './Trailer.js';
import { IMAGE_PLACEHOLDERS, resolveImageUrl } from './utils/modelUtils.js';

/**
 * Season
 * Domain model representing a single season of a TV series in the active request language.
 */
export class Season {
  /** @type {string|null} */
  airDate;
  /** @type {string} */
  name;
  /** @type {string} */
  seriesName;
  /** @type {string} */
  overview;
  /** @type {string|null} */
  posterUrl;

  /**
   * @param {Object} [data={}]
   * @param {number|string|null} [data.id]
   * @param {import('./MediaStats.js').MediaStats|null} [data.stats]
   * @param {import('./Review.js').Review[]|null} [data.reviews]
   * @param {number|string|null} [data.seriesId]
   * @param {number|string|null} [data.series_id]
   * @param {string|null} [data.seriesName]
   * @param {number|string|null} [data.seasonNumber]
   * @param {number|null} [data.season_number]
   * @param {string|null} [data.name]
   * @param {string|null} [data.overview]
   * @param {string|null} [data.airDate]
   * @param {string|null} [data.air_date]
   * @param {string|null} [data.posterUrl]
   * @param {string|null} [data.poster_path]
   * @param {number|null} [data.voteAverage]
   * @param {number|null} [data.vote_average]
   * @param {number|null} [data.episodeCount]
   * @param {number|null} [data.episode_count]
   * @param {Array<Object>} [data.episodes]
   * @param {Array<Object>} [data.cameos]
   * @param {Array<Object>|Object} [data.trailers]
   * @param {Array<Object>|{ results?: Array<Object> }} [data.videos]
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.mediaType = 'season';
    if (data.stats !== undefined) this.stats = data.stats;
    if (data.reviews !== undefined) this.reviews = data.reviews;
    this.seriesId = data.seriesId || data.series_id || null;
    this.seasonNumber = data.seasonNumber ?? data.season_number ?? 0;

    this.seriesName = String(data.seriesName || '');
    this.name = String(data.name || '');
    this.overview = String(data.overview || '');
    this.airDate = data.airDate || data.air_date || null;
    this.posterUrl = (typeof data.posterUrl === 'string' && data.posterUrl) || (data.poster_path ? `https://image.tmdb.org/t/p/w500${data.poster_path}` : null);
    this.voteAverage = Number(data.voteAverage ?? data.vote_average) || 0;
    this.episodeCount = data.episodeCount ?? data.episode_count ?? (data.episodes?.length || 0);

    this.episodes = (data.episodes || []).map((ep) =>
      ep instanceof Episode
        ? ep
        : new Episode({
          ...ep,
          seriesId: this.seriesId,
          seriesName: ep?.seriesName || this.seriesName,
          seasonNumber: this.seasonNumber
        })
    );
    this.cameos = (data.cameos || []).map((c) => (c instanceof Cameo ? c : new Cameo(c)));
    this.trailers = Trailer.fromVideos(data.trailers || data.videos);
  }

  /** @param {string} [size] @returns {string} */
  getPosterUrl(size = undefined) {
    return resolveImageUrl(this.posterUrl, IMAGE_PLACEHOLDERS.POSTER, size);
  }

  /** @param {string} [lang='it'] @returns {Array<import('./Trailer.js').Trailer>} */
  getTrailersByPlatform(lang = DEFAULT_LANGUAGE_KEY) {
    return Trailer.selectByPlatform(this.trailers, lang);
  }
}
