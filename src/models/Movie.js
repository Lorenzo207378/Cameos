import { formatStatusLabel, getLocalizedGenres } from '../utils/media/mediaLabels.js';
import { DEFAULT_LANGUAGE_KEY } from '../utils/language/languages.js';
import { formatMillions, formatRuntime } from '../utils/formatters/itemFormatters.js';
import { dedupeCast, selectCrewByRole } from '../utils/formatters/personFormatters.js';
import { Cameo } from './Cameo.js';
import { WatchProvider } from './WatchProvider.js';
import { Trailer } from './Trailer.js';
import { IMAGE_PLACEHOLDERS, normalizeMediaArtwork, normalizeMediaMetrics, resolveImageUrl, isMediaUpcoming } from './utils/modelUtils.js';

/**
 * Movie
 * Domain model representing a Movie in the active request language.
 */
export class Movie {
  /** @type {number} */
  voteAverage;
  /** @type {number} */
  voteCount;
  /** @type {number} */
  popularity;
  /** @type {string} */
  title;
  /** @type {string} */
  overview;
  /** @type {string} */
  tagline;
  /** @type {string|null} */
  posterUrl;
  /** @type {string|null} */
  backdropUrl;
  /** @type {Array<{ key: string, items: Array<import('./WatchProvider.js').WatchProvider> }>} */
  watchProviders;
  /** @type {Array<import('./Trailer.js').Trailer>} */
  trailers;
  /** @type {Array<Object>} */
  recommendations;
  /** @type {Array<Object>} */
  similar;

  /**
   * @param {Object} [data={}]
   * @param {number|string|null} [data.id]
   * @param {import('./MediaStats.js').MediaStats|null} [data.stats]
   * @param {import('./Review.js').Review[]|null} [data.reviews]
   * @param {boolean} [data.video=false]
   * @param {string|null} [data.title]
   * @param {string|null} [data.name]
   * @param {string|null} [data.originalTitle]
   * @param {string|null} [data.original_title]
   * @param {string|null} [data.overview]
   * @param {string|null} [data.releaseDate]
   * @param {string|null} [data.release_date]
   * @param {number|null} [data.runtime]
   * @param {string|null} [data.status]
   * @param {string|null} [data.tagline]
   * @param {number|null} [data.budget]
   * @param {number|null} [data.revenue]
   * @param {Array<Object>} [data.genres]
   * @param {Array<number>} [data.genreIds]
   * @param {Array<number>} [data.genre_ids]
   * @param {Array<Object>} [data.productionCompanies]
   * @param {Array<Object>} [data.production_companies]
   * @param {number|null} [data.voteAverage]
   * @param {number|null} [data.vote_average]
   * @param {number|null} [data.voteCount]
   * @param {number|null} [data.vote_count]
   * @param {number|null} [data.popularity]
   * @param {string|null} [data.originalLanguage]
   * @param {string|null} [data.original_language]
   * @param {Array<Object>} [data.cast]
   * @param {Object|null} [data.credits]
   * @param {Array<Object>} [data.crew]
   * @param {Array<Object>} [data.cameos]
   * @param {string|null} [data.posterUrl]
   * @param {string|null} [data.backdropUrl]
   * @param {string|null} [data.poster_path]
   * @param {string|null} [data.backdrop_path]
   * @param {Array<Object>|Object} [data.watchProviders]
   * @param {Array<Object>|Object} [data.trailers]
   * @param {Array<Object>|{ results?: Array<Object> }} [data.videos]
   * @param {Array<Object>|{ results?: Array<Object> }|null} [data.recommendations]
   * @param {Array<Object>|{ results?: Array<Object> }|null} [data.similar]
   */
  constructor(data = {}) {
    this.id = data.id ?? null;
    this.mediaType = 'movie';
    if (data.stats !== undefined) this.stats = data.stats;
    if (data.reviews !== undefined) this.reviews = data.reviews;
    this.video = data.video === true;

    this.title = String(data.title || data.name || '');
    this.originalTitle = data.originalTitle || data.original_title || '';
    this.overview = String(data.overview || '');
    this.tagline = String(data.tagline || '');

    this.releaseDate = data.releaseDate || data.release_date || null;
    this.runtime = data.runtime ?? null;
    this.status = data.status || '';

    this.budget = Number(data.budget) || 0;
    this.revenue = Number(data.revenue) || 0;

    this.genres = data.genres || [];
    this.genreIds = data.genreIds || data.genre_ids || this.genres.map((g) => g.id);

    this.productionCompanies = data.productionCompanies || data.production_companies || [];

    ({ posterUrl: this.posterUrl, backdropUrl: this.backdropUrl } = normalizeMediaArtwork(data));
    ({ voteAverage: this.voteAverage, voteCount: this.voteCount, popularity: this.popularity } = normalizeMediaMetrics(data));

    this.originalLanguage = data.originalLanguage || data.original_language || '';

    this.cast = dedupeCast(data.cast || data.credits?.cast || []);
    this.crew = data.crew || data.credits?.crew || [];

    this.cameos = (data.cameos || []).map((c) =>
      c instanceof Cameo ? c : new Cameo({ ...c, mediaId: this.id, mediaType: 'movie', mediaTitle: c.mediaTitle || this.title })
    );

    this.watchProviders = WatchProvider.fromPayload(data.watchProviders || data['watch/providers']?.results);
    this.trailers = Trailer.fromVideos(data.trailers || data.videos);

    this.recommendations = Array.isArray(data.recommendations) ? data.recommendations : (data.recommendations?.results || []);
    this.similar = Array.isArray(data.similar) ? data.similar : (data.similar?.results || []);
  }

  /**
   * @param {string} [lang='it']
   * @returns {Array<import('./Trailer.js').Trailer>}
   */
  getTrailersByPlatform(lang = DEFAULT_LANGUAGE_KEY) {
    return Trailer.selectByPlatform(this.trailers, lang);
  }

  /** @param {string} [lang] @returns {string} */
  getStatusLabel(lang = undefined) {
    return formatStatusLabel(this.status, lang, 'status.released');
  }

  /** @param {string} [lang] @returns {Array<Object>} */
  getGenres(lang = undefined) {
    return getLocalizedGenres(this.genres, lang);
  }

  /** @returns {Array<Object>} */
  getDirectors() {
    return selectCrewByRole(this.crew, 'detail.directing');
  }

  /** @returns {Array<Object>} */
  getWriters() {
    return selectCrewByRole(this.crew, 'detail.writing');
  }

  /** @param {string} [lang] @returns {string} */
  getBudget(lang = undefined) {
    return formatMillions(this.budget, lang);
  }

  /** @param {string} [lang] @returns {string} */
  getRevenue(lang = undefined) {
    return formatMillions(this.revenue, lang);
  }

  /** @param {string} [lang] @returns {string|null} */
  getRuntime(lang = undefined) {
    return formatRuntime(this.runtime, lang);
  }

  /** @param {string} [size] @returns {string} */
  getPosterUrl(size = undefined) {
    return resolveImageUrl(this.posterUrl, IMAGE_PLACEHOLDERS.POSTER, size);
  }

  /** @param {string} [size] @returns {string} */
  getBackdropUrl(size = undefined) {
    return resolveImageUrl(this.backdropUrl, IMAGE_PLACEHOLDERS.BACKDROP, size);
  }

  /** @param {string} [today] @returns {boolean} */
  isUpcoming(today) {
    return isMediaUpcoming(this, today);
  }
}
