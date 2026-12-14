import { apiService as defaultApiService } from '../../service/ApiService.js';
import { isMediaUpcoming } from '../../models/utils/modelUtils.js';
import { normalizeMediaSearch, emptySearchPage } from '../../utils/media/search.js';
import { getExcludedGenresParam, isExcludedMedia } from '../../utils/media/mediaLabels.js';

/**
 * MediaCatalogBackend
 * Operazioni remote condivise esclusivamente dai backend di catalogo TMDB (MovieBackend e SeriesBackend):
 * prossime uscite, categorie, trending, generi e ricerca per titolo o genere.
 * @template T
 */
export class MediaCatalogBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   * @param {'movie'|'tv'} [mediaType='movie']
   * @param {function(new:T, Object)} [ModelClass]
   */
  constructor(apiService = defaultApiService, mediaType = 'movie', ModelClass = undefined) {
    this.apiService = apiService;
    this.mediaType = mediaType;
    /** @type {function(new:T, Object)} */
    this.ModelClass = /** @type {any} */ (ModelClass);
  }

  /**
   * Recupera l'elenco localizzato dei generi per il tipo di media del backend (`movie` o `tv`).
   * @param {Record<string, any>} [params={}]
   */
  async getGenresList(params = {}) {
    return this.apiService.getGenres(this.mediaType, params);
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
   * Ricerca remota condivisa tra MovieBackend e SeriesBackend (titolo o genere).
   * @param {import('../../utils/media/search.js').MediaSearchParams} [params={}]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<T> }>}
   */
  async _searchMedia(params = {}) {
    const search = normalizeMediaSearch(params);
    const { searchBy, query, page, language } = search;
    const isMovie = this.mediaType === 'movie';
    let data;

    if (searchBy === 'title') {
      if (!query) return emptySearchPage();
      data = isMovie
        ? await this.apiService.searchMovie({ query, page, language })
        : await this.apiService.searchTv({ query, page, language });
    } else {
      // Se manca `genreId`, risolve il nome genere localizzato interrogando il registro generi TMDB.
      let genreId = search.genreId;
      if (!genreId) {
        const genresData = await this.getGenresList({ language });
        const targetGenre = query.toLowerCase();
        genreId = genresData.genres?.find((genre) => genre.name.toLowerCase() === targetGenre)?.id;
        if (!genreId) return emptySearchPage(page);
      }
      data = isMovie
        ? await this.apiService.searchMoviesByGenre({ genreId, page, language })
        : await this.apiService.searchSeriesByGenre({ genreId, page, language });
    }

    // Il primo filtro scarta i contenuti video/esclusi presenti sul payload grezzo;
    // il secondo verifica anche i titoli risolti sul modello di dominio.
    const results = (data.results || [])
      .filter((item) => !isExcludedMedia(item))
      .map((item) => new this.ModelClass(item))
      .filter((model) => !isExcludedMedia(model));

    return { ...data, results };
  }
}
