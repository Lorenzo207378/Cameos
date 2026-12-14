import { BaseRepository, STORES } from './BaseRepository.js';
import { normalizeMediaSearch, emptySearchPage } from '../utils/media/search.js';
import { isExcludedMedia } from '../utils/media/mediaLabels.js';

/**
 * MediaCatalogRepository
 * Specialized Repository base class for media catalog queries, localized genres, and media search.
 * Keeps catalog-domain persistence helpers separate from generic offline/TTL mechanics in BaseRepository.
 */
export class MediaCatalogRepository extends BaseRepository {
  /**
   * @param {any} backend
   * @param {import('../storage/IndexedDBService.js').IndexedDBService} [storage]
   * @param {'movie'|'tv'} [mediaType='movie']
   */
  constructor(backend, storage = undefined, mediaType = 'movie') {
    super(storage);
    /** @type {any} */
    this.backend = backend;
    this.mediaType = mediaType;
  }
  /**
   * Centralize catalog pagination queries (discover, upcoming, category, trending).
   * @protected
   * @template T
   * @param {function(new:T, Object)} ModelClass
   * @param {Object} options
   * @param {string} options.prefix
   * @param {Object} [options.queryParams={}]
   * @param {string} [options.language]
   * @param {boolean} [options.cache=true]
   * @param {boolean} [options.force=false]
   * @param {Function} options.fetchRemote
   * @param {Function} [options.saveItems]
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  async _executeMediaCatalogPage(ModelClass, {
    prefix,
    queryParams = {},
    language = undefined,
    cache = true,
    force = false,
    fetchRemote,
    saveItems = undefined
  }) {
    const lang = this.normalizeLanguage(language);
    const queryKey = this.buildCacheKey(prefix, { ...queryParams, language: lang });
    return this._executePaginatedQuery(queryKey, () => fetchRemote(lang), ModelClass, {
      cache,
      force,
      onSaveItems: saveItems ? (results) => saveItems(results, lang) : undefined
    });
  }

  /**
   * Get localized genres list cached using the unified TTL + Network-First policy.
   * @param {Object} [options={}]
   * @param {string} [options.language]
   * @param {boolean} [options.force=false]
   * @returns {Promise<{ genres: Array<{ id: number, name: string }> }>}
   */
  async getGenresList({ language = undefined, force = false } = {}) {
    const lang = this.normalizeLanguage(language);
    const cacheKey = this.buildCacheKey(`genres_${this.mediaType}`, { language: lang });
    return this.executeCatalogQuery({
      storeName: STORES.QUERIES,
      force,
      context: cacheKey,
      fetchRemote: () => this.backend.getGenresList({ language: lang }),
      saveLocal: (data) => this.storage.put(STORES.QUERIES, { cacheKey, cachedAt: Date.now(), data }),
      getLocal: async (prefetchedRecord) => (
        prefetchedRecord !== undefined
          ? prefetchedRecord
          : await this.storage.get(STORES.QUERIES, cacheKey)
      )?.data ?? null
    });
  }

  /**
   * Share query keys and TTL + Network-First caching across both media repositories.
   * @protected
   * @template {{ popularity?: number }} T
   * @param {import('../utils/media/search.js').MediaSearchParams} params
   * @param {function(new:T, Object)} ModelClass
   * @param {Object} options
   * @param {'movie'|'tv'} options.mediaType
   * @param {Function} options.saveItems
   * @param {Function} options.fetchRemote
   * @returns {Promise<{ page: number, total_pages: number, total_results: number, results: Array<*> }>}
   */
  async _executeMediaSearch(params, ModelClass, { mediaType, saveItems, fetchRemote }) {
    const search = normalizeMediaSearch(params);
    const { searchBy, query, genreId, page } = search;
    if (searchBy === 'title' && !query) return emptySearchPage();
    const language = this.normalizeLanguage(search.language);
    const isMovie = mediaType === 'movie';
    const prefix = isMovie ? 'search_movies' : 'search_series';
    const queryKey = this.buildCacheKey(searchBy === 'title' ? prefix : `${prefix}_by_${searchBy}`, {
      ...(genreId ? { genreId } : { query: query.toLowerCase() }),
      page, language
    });
    const response = await this._executePaginatedQuery(queryKey, () => fetchRemote({ ...search, language }), ModelClass, {
      force: Boolean(params?.force),
      onSaveItems: (results) => saveItems(results, language)
    });
    return { ...response, results: response.results.filter((item) => !isExcludedMedia(item)) };
  }
}

export { STORES };
