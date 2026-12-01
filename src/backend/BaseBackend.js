import { apiService as defaultApiService } from '../service/ApiService.js';
import { normalizeMediaSearch, emptySearchPage } from '../utils/media/search.js';
import { isExcludedMedia } from '../models/utils/mediaLabels.js';

const PAGE_SIZE = 20;

/**
 * BaseBackend
 * Operazioni remote condivise dai backend TMDB (discover, categorie, trending, ricerca).
 */
export class BaseBackend {
  /** @param {import('../service/ApiService.js').ApiService} [apiService] */
  constructor(apiService = defaultApiService) {
    this.apiService = apiService;
  }

  /** Recupera l'elenco localizzato dei generi per film o serie TV. */
  _getGenres(mediaType, params = {}) {
    return this.apiService.getGenres(mediaType, params);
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
   * Esegue una chiamata `/discover` traducendo i filtri UI nei parametri TMDB.
   * @template T
   * @param {Record<string, any>|undefined} params
   * @param {(queryParams: Record<string, any>) => Promise<Record<string, any>>} discoverCall
   * @param {function(new:T, Object)} ModelClass
   */
  async _discoverMedia(params, discoverCall, ModelClass) {
    const {
      page = 1,
      sortBy = 'popularity.desc',
      genreId = undefined,
      watchProviderId = undefined,
      keywords = undefined,
      language = undefined
    } = params || {};

    const data = await discoverCall({
      page,
      sort_by: sortBy,
      with_genres: genreId,
      with_watch_providers: watchProviderId,
      watch_region: watchProviderId ? 'IT' : undefined,
      with_keywords: keywords,
      language
    });

    return this._mapPaginatedResults(data, (item) => new ModelClass(item));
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

    const data = await discoverCall({
      page,
      sort_by: sortBy,
      [dateField]: today,
      language,
      ...(categoryConfig.genreId ? { with_genres: categoryConfig.genreId } : {}),
      ...(categoryConfig.additionalParams || {})
    });

    return this._mapPaginatedResults(data, (item) => new ModelClass(item));
  }

  /**
   * Recupera i titoli di tendenza applicando eventuale filtro sugli gia' usciti e limite risultati.
   * @template T
   * @param {Record<string, any>|undefined} params
   * @param {{
   *   dateFields: [string, string],
   *   trendingCall: (timeWindow: string, opts: { page: number, language?: string }) => Promise<Record<string, any>>,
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

    const data = await trendingCall(timeWindow, { page, language });
    let items = data.results || [];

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
   * Risolve l'ID della persona piu' pertinente (preferendo una corrispondenza esatta sul nome).
   * @param {string} [query='']
   * @param {string} [language]
   * @returns {Promise<number|undefined>}
   */
  async _resolvePersonId(query = '', language = undefined) {
    if (!query) return undefined;
    const data = await this.apiService.searchPeople({ query, page: 1, language });
    const people = data.results || [];
    const targetName = query.toLowerCase();
    const match = people.find((item) => item.name?.toLowerCase() === targetName) || people[0];
    return match?.id;
  }

  /**
   * Cerca i crediti di un attore o regista, deduplica per ID, ordina per popolarita' e pagina.
   * @param {'movie'|'tv'} mediaType
   * @param {import('../utils/media/search.js').MediaSearchParams} params
   */
  async _searchPersonCredits(mediaType, { searchBy, query, personId = undefined, page = 1, language = undefined }) {
    const resolvedPersonId = personId ?? (await this._resolvePersonId(query, language));
    if (!resolvedPersonId) {
      return emptySearchPage(page);
    }

    const credits = await this.apiService.getPersonMediaCredits(resolvedPersonId, mediaType, { language });
    const rawItems = searchBy === 'actor'
      ? (credits.cast || [])
      : (credits.crew || []).filter((item) => item.job === 'Director');

    const uniqueById = new Map();
    for (const item of rawItems) {
      if (item.id === null || item.id === undefined) continue;

      const numericId = Number(item.id);
      if (uniqueById.has(numericId)) continue;

      const candidateTitle = item.title || item.name || Object.values(item.titles || {})[0] || '';
      const excluded = isExcludedMedia({
        ...item,
        genreIds: item.genreIds || item.genre_ids,
        title: candidateTitle
      });
      if (!excluded) {
        uniqueById.set(numericId, item);
      }
    }

    const sortedResults = Array.from(uniqueById.values()).sort(
      (a, b) => (b.popularity || 0) - (a.popularity || 0)
    );
    const start = (page - 1) * PAGE_SIZE;

    return {
      page,
      total_results: sortedResults.length,
      total_pages: Math.ceil(sortedResults.length / PAGE_SIZE),
      results: sortedResults.slice(start, start + PAGE_SIZE)
    };
  }

  /**
   * Ricerca remota condivisa tra MovieBackend e SeriesBackend (titolo, genere, attore o regista).
   * @template T
   * @param {'movie'|'tv'} mediaType
   * @param {import('../utils/media/search.js').MediaSearchParams} params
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
    } else if (searchBy === 'genre') {
      let genreId = search.genreId;
      if (!genreId) {
        const genresData = await this.apiService.getGenres(mediaType, { language });
        const targetGenre = query.toLowerCase();
        genreId = genresData.genres?.find((genre) => genre.name.toLowerCase() === targetGenre)?.id;
        if (!genreId) return emptySearchPage(page);
      }
      data = mediaType === 'movie'
        ? await this.apiService.searchMoviesByGenre({ genreId, page, language })
        : await this.apiService.searchSeriesByGenre({ genreId, page, language });
    } else {
      data = await this._searchPersonCredits(mediaType, search);
    }

    // Il primo filtro scarta i contenuti video/ruoli presenti solo sul payload grezzo;
    // il secondo verifica anche i titoli risolti sul modello di dominio.
    const results = (data.results || [])
      .filter((item) => !isExcludedMedia(item))
      .map((item) => new ModelClass(item))
      .filter((model) => !isExcludedMedia(model));

    return { ...data, results };
  }
}

export default BaseBackend;
