import { apiService as defaultApiService } from '../../service/ApiService.js';
import { Movie } from '../../models/Movie.js';
import { MOVIE_CATEGORY_CONFIG } from '../../utils/media/mediaCategoryConfig.js';
import { MediaCatalogBackend } from '../base/MediaCatalogBackend.js';
import { buildMediaReference } from '../../utils/media/mediaReference.js';

/**
 * MovieBackend
 * Scope: Handles movies listing, searching, filtering, and detail extraction.
 * Transforms UI parameters into TMDB Movie API calls via ApiService and returns typed domain models (Movie).
 */

/** @extends {MediaCatalogBackend<Movie>} */
export class MovieBackend extends MediaCatalogBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   * @param {import('../reviews/ReviewBackend.js').ReviewBackend} [reviewBackend]
   */
  constructor(apiService = defaultApiService, reviewBackend = undefined) {
    super(apiService, 'movie', Movie, reviewBackend);
  }

  /**
   * Get upcoming movies whose release date is strictly in the future and not released
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Movie> }>}
   */
  getUpcomingMovies(params = {}) {
    return this._getUpcomingMedia(params);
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
  getMoviesByCategory(categoryKey, params = {}) {
    if (categoryKey === 'upcoming') {
      return this.getUpcomingMovies(params);
    }
    return this._getMediaByCategory(MOVIE_CATEGORY_CONFIG, categoryKey, params);
  }

  /**
   * Get trending movies from the last 30 days
   * @param {Object} [params={}]
   * @param {number} [params.page=1]
   * @param {string} [params.language]
   * @param {number} [params.limit=10]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Movie> }>}
   */
  getTrendingMovies(params = {}) {
    return this._getTrendingMedia(params);
  }

  /**
   * Search movies by title.
   * @param {{ query?: string, page?: number, language?: string }} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<Movie> }>}
   */
  searchMovies(params = {}) {
    return this._searchMedia(params);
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

    const [data, community] = await Promise.all([
      this.apiService.getMovieDetails(movieId, {
        append_to_response: appendCredits ? 'credits,watch/providers,videos,recommendations,similar' : '',
        language
      }),
      appendCredits ? this._getCommunityData(buildMediaReference('movie', movieId)) : null
    ]);

    return new Movie({ ...data, ...community });
  }
}

export const movieBackend = new MovieBackend();
