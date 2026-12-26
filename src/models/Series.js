import { DEFAULT_LANGUAGE_KEY } from '../utils/language/languages.js';
import { formatStatusLabel, getLocalizedGenres } from '../utils/media/mediaLabels.js';
import { dedupeCast, selectCrewByRole } from '../utils/formatters/personFormatters.js';
import { Season } from './Season.js';
import { Cameo } from './Cameo.js';
import { WatchProvider } from './WatchProvider.js';
import { Trailer } from './Trailer.js';
import { IMAGE_PLACEHOLDERS, normalizeMediaArtwork, normalizeMediaMetrics, resolveImageUrl, isMediaUpcoming } from './utils/modelUtils.js';

/**
 * Series
 * Domain model representing a TV Series in the active request language.
 */
export class Series {
  /** @type {number} */
  voteAverage;
  /** @type {number} */
  voteCount;
  /** @type {number} */
  popularity;
  /** @type {string} */
  name;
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
   * @param {string|null} [data.name]
   * @param {string|null} [data.title]
   * @param {string|null} [data.originalName]
   * @param {string|null} [data.original_name]
   * @param {string|null} [data.overview]
   * @param {string|null} [data.firstAirDate]
   * @param {string|null} [data.first_air_date]
   * @param {string|null} [data.lastAirDate]
   * @param {string|null} [data.last_air_date]
   * @param {string|null} [data.status]
   * @param {string|null} [data.tagline]
   * @param {number|null} [data.numberOfSeasons]
   * @param {number|null} [data.number_of_seasons]
   * @param {Array<Object>} [data.seasons]
   * @param {number|null} [data.numberOfEpisodes]
   * @param {number|null} [data.number_of_episodes]
   * @param {Object|null} [data.upcomingSeason]
   * @param {Object|null} [data.upcoming_season]
   * @param {Array<Object>} [data.genres]
   * @param {Array<number>} [data.genreIds]
   * @param {Array<number>} [data.genre_ids]
   * @param {Array<Object>} [data.createdBy]
   * @param {Array<Object>} [data.created_by]
   * @param {Array<Object>} [data.networks]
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
   * @param {Array<Object>} [data.crew]
   * @param {Object|null} [data.credits]
   * @param {Object|null} [data.aggregate_credits]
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
    this.mediaType = 'tv';
    if (data.stats !== undefined) this.stats = data.stats;
    if (data.reviews !== undefined) this.reviews = data.reviews;

    this.name = String(data.name || data.title || '');
    this.originalName = data.originalName || data.original_name || '';
    this.overview = String(data.overview || '');
    this.tagline = String(data.tagline || '');

    this.firstAirDate = data.firstAirDate || data.first_air_date || null;
    this.lastAirDate = data.lastAirDate || data.last_air_date || null;
    this.status = data.status || '';

    this.numberOfSeasons = Number(data.numberOfSeasons ?? data.number_of_seasons) || (data.seasons?.length || 0);
    this.numberOfEpisodes = Number(data.numberOfEpisodes ?? data.number_of_episodes) || 0;
    this.upcomingSeason = data.upcomingSeason || data.upcoming_season || null;

    this.genres = data.genres || [];
    this.genreIds = data.genreIds || data.genre_ids || this.genres.map((g) => g.id);

    this.createdBy = data.createdBy || data.created_by || [];
    this.networks = data.networks || [];
    this.productionCompanies = data.productionCompanies || data.production_companies || [];

    ({ posterUrl: this.posterUrl, backdropUrl: this.backdropUrl } = normalizeMediaArtwork(data));
    ({ voteAverage: this.voteAverage, voteCount: this.voteCount, popularity: this.popularity } = normalizeMediaMetrics(data));

    this.originalLanguage = data.originalLanguage || data.original_language || '';

    this.seasons = (data.seasons || []).map((s) => {
      if (s instanceof Season) {
        if (!s.seriesName) s.seriesName = this.name;
        return s;
      }
      return new Season({ ...s, seriesId: this.id, seriesName: this.name });
    });
    this.cast = dedupeCast(data.cast || data.credits?.cast || data.aggregate_credits?.cast || []);
    this.crew = data.crew || data.credits?.crew || data.aggregate_credits?.crew || [];

    this.cameos = (data.cameos || []).map((c) => (c instanceof Cameo ? c : new Cameo(c)));
    this.watchProviders = WatchProvider.fromPayload(data.watchProviders || data['watch/providers']?.results);
    this.trailers = Trailer.fromVideos(data.trailers || data.videos);

    this.recommendations = Array.isArray(data.recommendations) ? data.recommendations : (data.recommendations?.results || []);
    this.similar = Array.isArray(data.similar) ? data.similar : (data.similar?.results || []);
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
  getStatusLabel(lang = undefined) {
    return formatStatusLabel(this.status, lang, 'status.unknown');
  }

  /** @param {string} [size] @returns {string} */
  getPosterUrl(size = undefined) {
    return resolveImageUrl(this.posterUrl, IMAGE_PLACEHOLDERS.POSTER, size);
  }

  /** @param {string} [size] @returns {string} */
  getBackdropUrl(size = undefined) {
    return resolveImageUrl(this.backdropUrl, IMAGE_PLACEHOLDERS.BACKDROP, size);
  }

  /** @param {string} [lang='it'] @returns {Array<import('./Trailer.js').Trailer>} */
  getTrailersByPlatform(lang = DEFAULT_LANGUAGE_KEY) {
    return Trailer.selectByPlatform(this.trailers, lang);
  }

  /** @param {string} [today] @returns {boolean} */
  isUpcoming(today) {
    return isMediaUpcoming(this, today);
  }
}
