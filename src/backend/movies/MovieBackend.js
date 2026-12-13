import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Movie, isMediaUpcoming } from '../../models/Movie.js';
import { EXCLUDED_MOVIE_GENRES_PARAM, isExcludedMedia } from '../../models/utils/mediaLabels.js';
import { MOVIE_CATEGORY_CONFIG } from '../../utils/media/mediaCategoryConfig.js';
import { MediaCatalogBackend } from '../base/MediaCatalogBackend.js';

/**
 * MovieBackend
 * Scope: Handles movies listing, searching, filtering, and detail extraction.
 * Transforms UI parameters into TMDB Movie API calls via ApiService and returns typed domain models (Movie).
 */

export class MovieBackend extends MediaCatalogBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   */
  constructor(apiService = defaultApiService) {
    super(apiService, 'movie');
  }

  /**
   * Get upcoming movies whose release date is strictly in the future and not released
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Movie> }>}
   */
  async getUpcomingMovies({ page = 1, language = undefined } = {}) {
    /** @type {import('../../service/ApiServiceHelpers.js').ApiPage} */
    const data = await this.apiService.getUpcomingMovies({
      page,
      language,
      without_genres: EXCLUDED_MOVIE_GENRES_PARAM
    });
    const today = new Date().toISOString().slice(0, 10);
    const futureMovies = (data.results || []).filter((item) => isMediaUpcoming(item, today) && !isExcludedMedia(item));
    return this._mapPaginatedResults({ ...data, results: futureMovies }, (item) => new Movie(item));
  }

  /**
   * Get movies by category/genre
   * @param {string} categoryKey
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {string} [params.sortBy='popularity.desc']
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Movie> }>}
   */
  async getMoviesByCategory(categoryKey, params = {}) {
    return this._getMediaByCategory(MOVIE_CATEGORY_CONFIG, categoryKey, params, {
      dateField: 'primary_release_date.lte',
      getUpcoming: (opts) => this.getUpcomingMovies(opts),
      discoverCall: (queryParams) => this.apiService.discoverMovie(queryParams),
      ModelClass: Movie
    });
  }

  /**
   * Get trending movies (today, this week or this month)
   * @param {Object} [params={}]
   * @param {string} [params.timeWindow='month']
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {boolean} [params.onlyReleased]
   * @param {number} [params.limit=10]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Movie> }>}
   */
  async getTrendingMovies(params = {}) {
    return this._getTrendingMedia(params, {
      dateFields: ['releaseDate', 'release_date'],
      trendingCall: (timeWindow, opts) => this.apiService.getTrendingMovies(timeWindow, opts),
      ModelClass: Movie
    });
  }

  /**
   * Search movies by title or genre.
   * @param {import('../../utils/media/search.js').MediaSearchParams} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Movie> }>}
   */
  async searchMovies(params = {}) {
    // Blank spaces are removed by the shared search normalizer.
    return this._searchMedia('movie', params, Movie);
  }

  /**
   * Get movie details with full cast and crew credits as domain Model
   * @param {Object} [params={}]
   * @param {number|string} [params.movieId]
   * @param {boolean} [params.appendCredits=true]
   * @param {string} [params.language]
   * @returns {Promise<Movie>}
   */
  async getMovieDetails({ movieId, appendCredits = true, language } = {}) {
    if (!movieId) throw new Error('movieId is required');

    const data = await this.apiService.getMovieDetails(movieId, {
      append_to_response: appendCredits ? 'credits,watch/providers,videos,recommendations,similar' : '',
      language
    });

    return new Movie(data);
  }
}

export const movieBackend = new MovieBackend();
