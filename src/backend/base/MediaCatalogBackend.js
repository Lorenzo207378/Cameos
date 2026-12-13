import { apiService as defaultApiService } from '../../service/ApiService.js';
import { normalizeMediaSearch, emptySearchPage } from '../../utils/media/search.js';
import {
  EXCLUDED_MOVIE_GENRES_PARAM,
  EXCLUDED_TV_GENRES_PARAM,
  EXCLUDED_TV_WITH_TALK_GENRES_PARAM,
  TALK_SHOW_GENRE_ID,
  isExcludedMedia
} from '../../models/utils/mediaLabels.js';

/**
 * MediaCatalogBackend
 * Operazioni remote condivise esclusivamente dai backend di catalogo TMDB (MovieBackend e SeriesBackend):
 * categorie, trending, generi e ricerca per titolo o genere.
 */
export class MediaCatalogBackend {
  /**
   * @param {import('../../service/ApiService.js').ApiService} [apiService]
   * @param {'movie'|'tv'} [mediaType='movie']
   */
  constructor(apiService = defaultApiService, mediaType = 'movie') {
    this.apiService = apiService;
    this.mediaType = mediaType;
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
      page: data.page ?? 1,
      total_pages: data.total_pages ?? 1,
      total_results: data.total_results ?? 0,
      ...data,
      results: (data.results || []).map(mapItem)
    };
  }

  /**
   * Recupera una categoria del catalogo (o delega al feed `upcoming`).
   * @template T
   * @param {Record<string, any>} categoryConfigMap
   * @param {string} categoryKey
   * @param {Record<string, any>|undefined} params
   * @param {{
   *   dateField: string,
   *   getUpcoming: (opts: { page: number, language?: string }) => Promise<any>,
   *   discoverCall: (queryParams: Record<string, any>) => Promise<Record<string, any>>,
   *   ModelClass: function(new:T, Object)
   * }} config
   */
  async _getMediaByCategory(
    categoryConfigMap,
    categoryKey,
    params,
    { dateField, getUpcoming, discoverCall, ModelClass }
  ) {
    const { page = 1, language = undefined, sortBy = 'popularity.desc' } = params || {};
    if (categoryKey === 'upcoming') {
      return getUpcoming({ page, language });
    }

    const categoryConfig = categoryConfigMap[categoryKey] || {};
    const today = new Date().toISOString().slice(0, 10);
    const isTalkCategory = categoryConfig.genreId === TALK_SHOW_GENRE_ID;
    const withoutGenres = this.mediaType === 'movie'
      ? EXCLUDED_MOVIE_GENRES_PARAM
      : (isTalkCategory ? EXCLUDED_TV_WITH_TALK_GENRES_PARAM : EXCLUDED_TV_GENRES_PARAM);

    // Interroga `/discover` limitando ai titoli gia' usciti (<= oggi) ed escludendo generi non narrativi.
    const data = await discoverCall({
      page,
      sort_by: sortBy,
      [dateField]: today,
      language,
      without_genres: withoutGenres,
      ...(categoryConfig.genreId ? { with_genres: categoryConfig.genreId } : {}),
      ...(categoryConfig.additionalParams || {})
    });

    const filteredResults = (data.results || []).filter((item) => isTalkCategory || !isExcludedMedia(item));
    return this._mapPaginatedResults({ ...data, results: filteredResults }, (item) => new ModelClass(item));
  }

  /**
   * Recupera i titoli di tendenza applicando eventuale filtro sugli gia' usciti e limite risultati.
   * @template T
   * @param {Record<string, any>|undefined} params
   * @param {{
   *   dateFields: [string, string],
   *   trendingCall: (timeWindow: string, opts: { page: number, language?: string, without_genres?: string }) => Promise<Record<string, any>>,
   *   ModelClass: function(new:T, Object)
   * }} config
   */
  async _getTrendingMedia(params, { dateFields, trendingCall, ModelClass }) {
    const {
      timeWindow = 'month',
      page = 1,
      language = undefined,
      onlyReleased = undefined,
      limit = 10
    } = params || {};

    const withoutGenres = this.mediaType === 'movie'
      ? EXCLUDED_MOVIE_GENRES_PARAM
      : EXCLUDED_TV_GENRES_PARAM;
    const data = await trendingCall(timeWindow, { page, language, without_genres: withoutGenres });
    let items = (data.results || []).filter((item) => !isExcludedMedia(item));

    // Esclude i titoli non ancora usciti se richiesto dallo slider hero.
    if (onlyReleased) {
      const today = new Date().toISOString().slice(0, 10);
      items = items.filter((item) => {
        const releaseDate = item[dateFields[0]] || item[dateFields[1]];
        return !releaseDate || releaseDate <= today;
      });
    }

    if (typeof limit === 'number' && limit > 0) {
      items = items.slice(0, limit);
    }

    return this._mapPaginatedResults({ ...data, results: items }, (item) => new ModelClass(item));
  }

  /**
   * Ricerca remota condivisa tra MovieBackend e SeriesBackend (titolo o genere).
   * @template T
   * @param {'movie'|'tv'} mediaType
   * @param {import('../../utils/media/search.js').MediaSearchParams} params
   * @param {function(new:T, Object)} ModelClass
   */
  async _searchMedia(mediaType, params, ModelClass) {
    const search = normalizeMediaSearch(params);
    const { searchBy, query, page, language } = search;
    let data;

    if (searchBy === 'title') {
      if (!query) return emptySearchPage();
      data = mediaType === 'movie'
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
      data = mediaType === 'movie'
        ? await this.apiService.searchMoviesByGenre({ genreId, page, language })
        : await this.apiService.searchSeriesByGenre({ genreId, page, language });
    }

    // Il primo filtro scarta i contenuti video/esclusi presenti sul payload grezzo;
    // il secondo verifica anche i titoli risolti sul modello di dominio.
    const results = (data.results || [])
      .filter((item) => !isExcludedMedia(item))
      .map((item) => new ModelClass(item))
      .filter((model) => !isExcludedMedia(model));

    return { ...data, results };
  }
}
