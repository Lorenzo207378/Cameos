import { apiService as defaultApiService } from '../../service/ApiService.js';
import { reviewBackend as defaultReviewBackend } from '../reviews/ReviewBackend.js';
import { isMediaUpcoming } from '../../utils/media/mediaReference.js';
import { getExcludedGenresParam, isExcludedMedia } from '../../utils/media/mediaLabels.js';

/**
 * MediaCatalogBackend
 * Operazioni remote condivise esclusivamente dai backend di catalogo TMDB (MovieBackend e SeriesBackend):
 * prossime uscite, categorie, trending e ricerca per titolo.
 * @template T
 */
export class MediaCatalogBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   * @param {'movie'|'tv'} [mediaType='movie']
   * @param {function(new:T, Object)} [ModelClass]
   * @param {import('../reviews/ReviewBackend.js').ReviewBackend} [reviewBackend]
   */
  constructor(apiService = defaultApiService, mediaType = 'movie', ModelClass = undefined, reviewBackend = defaultReviewBackend) {
    this.apiService = apiService;
    this.reviewBackend = reviewBackend;
    this.mediaType = mediaType;
    /** @type {function(new:T, Object)} */
    this.ModelClass = /** @type {any} */ (ModelClass);
  }

  /**
   * Solo per i dettagli completi. Una lettura fallita lascia disponibile l'altra.
   * @param {import('../../utils/media/mediaReference.js').MediaReference} target
   */
  async _getCommunityData(target) {
    const reviewsRequest = target.mediaType === 'tv'
      ? this.reviewBackend.getSeriesReviews(target.mediaId)
      : this.reviewBackend.getMediaReviews(target.targetKey);
    const [stats, reviews] = await Promise.all([
      this.reviewBackend.getMediaStats(target).catch(() => null),
      reviewsRequest.catch(() => null)
    ]);
    return { stats, reviews };
  }

  /**
   * Converte una pagina grezza TMDB in modelli di dominio preservando i metadati di paginazione.
   * @param {Record<string, any>} [data={}]
   * @param {(item: any) => any} [mapItem]
   * @returns {{ page: number, total_pages: number, total_results: number, results: Array<any> }}
   */
  _mapPaginatedResults(data = {}, mapItem = (item) => item) {
    return {
      ...data,
      page: data.page ?? 1,
      total_pages: data.total_pages ?? 1,
      total_results: data.total_results ?? 0,
      results: (data.results || []).map(mapItem)
    };
  }

  /**
   * Recupera le nuove uscite strettamente future nella lingua attiva (1 GET, 0 chiamate N+1).
   * @param {{ page?: number, language?: string }} [params={}]
   * @param {number|string|Array<number|string>} [allowGenres]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<T> }>}
   */
  async _getUpcomingMedia(params = {}, allowGenres = undefined) {
    const { page = 1, language = undefined } = params || {};
    const queryParams = {
      page,
      language,
      without_genres: getExcludedGenresParam(this.mediaType, allowGenres)
    };
    const data = this.mediaType === 'movie'
      ? await this.apiService.getUpcomingMovies(queryParams)
      : await this.apiService.getUpcomingSeries(queryParams);
    const today = new Date().toISOString().slice(0, 10);
    const futureItems = (data.results || []).filter(
      (item) => isMediaUpcoming(item, today) && !isExcludedMedia(item, allowGenres)
    );
    return this._mapPaginatedResults({ ...data, results: futureItems }, (item) => new this.ModelClass(item));
  }

  /**
   * Recupera una categoria di genere del catalogo tramite `/discover`.
   * @param {Record<string, any>} categoryConfigMap
   * @param {string} categoryKey
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<T> }>}
   */
  async _getMediaByCategory(categoryConfigMap, categoryKey, params = {}) {
    const { page = 1, language, sortBy = 'popularity.desc' } = params || {};
    const categoryConfig = categoryConfigMap[categoryKey] || {};
    const today = new Date().toISOString().slice(0, 10);
    const isMovie = this.mediaType === 'movie';
    const dateField = isMovie ? 'primary_release_date.lte' : 'first_air_date.lte';
    const queryParams = {
      page,
      sort_by: sortBy,
      [dateField]: today,
      language,
      without_genres: getExcludedGenresParam(this.mediaType, categoryConfig.genreId),
      ...(categoryConfig.genreId ? { with_genres: categoryConfig.genreId } : {}),
      ...(categoryConfig.additionalParams || {})
    };

    // Interroga `/discover` limitando ai titoli gia' usciti (<= oggi) ed escludendo generi non narrativi.
    const data = isMovie
      ? await this.apiService.discoverMovie(queryParams)
      : await this.apiService.discoverTv(queryParams);

    const filteredResults = (data.results || []).filter((item) => !isExcludedMedia(item, categoryConfig.genreId));
    return this._mapPaginatedResults({ ...data, results: filteredResults }, (item) => new this.ModelClass(item));
  }

  /**
   * Recupera i titoli di tendenza già usciti applicando filtri di esclusione e limite risultati.
   * @param {Record<string, any>} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<T> }>}
   */
  async _getTrendingMedia(params = {}) {
    const { page = 1, language, limit = 10 } = params || {};
    const isMovie = this.mediaType === 'movie';
    const queryParams = {
      page,
      language,
      without_genres: getExcludedGenresParam(this.mediaType)
    };

    const data = isMovie
      ? await this.apiService.getTrendingMovies(queryParams)
      : await this.apiService.getTrendingTv(queryParams);

    const items = (data.results || [])
      .filter((item) => !isExcludedMedia(item))
      .slice(0, limit > 0 ? limit : undefined);

    return this._mapPaginatedResults({ ...data, results: items }, (item) => new this.ModelClass(item));
  }

  /**
   * Ricerca remota condivisa tra MovieBackend e SeriesBackend per titolo.
   * @param {{ query?: string, page?: number, language?: string }} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<T> }>}
   */
  async _searchMedia({ query = '', page = 1, language = undefined } = {}) {
    const normalizedPage = Math.max(1, Math.trunc(Number(page) || 1));
    const trimmedQuery = String(query ?? '').trim();
    if (!trimmedQuery) {
      return { page: normalizedPage, total_pages: 0, total_results: 0, results: [] };
    }

    const data = this.mediaType === 'movie'
      ? await this.apiService.searchMovie({ query: trimmedQuery, page: normalizedPage, language })
      : await this.apiService.searchTv({ query: trimmedQuery, page: normalizedPage, language });

    const results = (data.results || [])
      .filter((item) => !isExcludedMedia(item))
      .map((item) => new this.ModelClass(item));

    return this._mapPaginatedResults({ ...data, results });
  }
}
